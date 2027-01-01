import type { ScheduleItem } from "@heresy/contracts/schedule";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import type * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { normalizeWeek } from "./schedule.ts";
import type { ScheduleSettings } from "./schedule.ts";
import { Credentials, ScheduleWeek, TermLength } from "./schemas.ts";

export const MY_DU_ORIGIN = "https://my-du.astanait.edu.kz";

/** My DU did not do what was asked. Its message is for the user whose classes are synced. */
export class MyDuRequestError extends Schema.TaggedError<MyDuRequestError>()("MyDuRequestError", {
  reason: Schema.Literals([
    "unreachable",
    "credentialsRejected",
    "refreshFailed",
    "status",
    "unexpectedResponse",
  ]),
  status: Schema.optional(Schema.Number),
  /** For the logs, such as the field that My DU changed. */
  detail: Schema.optional(Schema.String),
}) {
  override get message() {
    switch (this.reason) {
      case "unreachable":
        return "Could not reach My DU. Saved classes are unchanged. Try again later.";
      case "credentialsRejected":
        return "Reconnect My DU to update your saved classes.";
      case "refreshFailed":
        return "My DU could not refresh your session. Try syncing again later.";
      case "status":
        return `My DU schedule request failed (${this.status}). Saved classes are unchanged.`;
      case "unexpectedResponse":
        return "Unexpected My DU response.";
    }
  }
}

export class MyDuClient extends Context.Service<
  MyDuClient,
  {
    readonly exchangeLoginCode: (code: string) => Effect.Effect<Credentials, MyDuRequestError>;
    /**
     * Every class of the period. My DU rotates the credentials as it goes: `onCredentials` saves
     * the new ones, or `null` once My DU rejects them.
     */
    readonly fetchSchedule: <E>(options: {
      readonly credentials: Credentials;
      readonly settings: ScheduleSettings;
      readonly onCredentials: (credentials: Credentials | null) => Effect.Effect<void, E>;
    }) => Effect.Effect<ReadonlyArray<ScheduleItem>, MyDuRequestError | E>;
  }
>()("@heresy/server/my-du/MyDuClient") {}

const unexpected = (detail: string) =>
  new MyDuRequestError({ reason: "unexpectedResponse", detail });

const isOk = ({ status }: HttpClientResponse.HttpClientResponse) => status >= 200 && status < 300;

const make = Effect.gen(function* () {
  const client = (yield* HttpClient.HttpClient).pipe(
    HttpClient.mapRequest((request) =>
      request.pipe(
        HttpClientRequest.prependUrl(`${MY_DU_ORIGIN}/api`),
        HttpClientRequest.setUrlParam("lang", "en"),
        HttpClientRequest.acceptJson,
      ),
    ),
  );

  const send = (request: HttpClientRequest.HttpClientRequest, credentials?: Credentials) =>
    client
      .execute(
        credentials
          ? HttpClientRequest.setHeader(
              request,
              "cookie",
              `access_token=${credentials.access_token}; refresh_token=${credentials.refresh_token}`,
            )
          : request,
      )
      .pipe(
        Effect.timeout("20 seconds"),
        Effect.mapError(() => new MyDuRequestError({ reason: "unreachable" })),
        Effect.filterOrFail(
          (response) => response.status < 300 || response.status >= 400,
          () => unexpected("a redirect"),
        ),
        // Never forward credential cookies to a redirect target.
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
      );

  const bodyText = (response: HttpClientResponse.HttpClientResponse) =>
    response.text.pipe(
      Effect.timeout("20 seconds"),
      Effect.mapError(() => new MyDuRequestError({ reason: "unreachable" })),
    );

  const decode =
    <S extends Schema.Constraint & { readonly DecodingServices: never }>(schema: S) =>
    (response: HttpClientResponse.HttpClientResponse) =>
      Effect.flatMap(bodyText(response), (text) =>
        Schema.decodeEffect(Schema.fromJsonString(schema))(text).pipe(
          // Names the field, so logs show what My DU changed.
          Effect.mapError((error) => unexpected(error.message.slice(0, 500))),
        ),
      );

  const decodeCredentials = (response: HttpClientResponse.HttpClientResponse) =>
    decode(Credentials)(response).pipe(
      // The detail could quote a token.
      Effect.catchTag("MyDuRequestError", (error) =>
        Effect.fail(error.reason === "unexpectedResponse" ? unexpected("credentials") : error),
      ),
    );

  return MyDuClient.of({
    exchangeLoginCode: Effect.fn("MyDuClient.exchangeLoginCode")(function* (code) {
      const response = yield* send(
        HttpClientRequest.bodyJsonUnsafe(HttpClientRequest.post("/auth/external-login"), {
          provider: "microsoft",
          token: code,
          email: null,
          device_info: { platform: "ios", device_id: null },
          avatar_url: null,
          first_name: null,
          last_name: null,
        }),
      );

      if (!isOk(response)) {
        return yield* new MyDuRequestError({
          reason: "status",
          status: response.status,
          // My DU's reply, e.g. 401 "Token verification failed".
          detail: (yield* bodyText(response)).slice(0, 500),
        });
      }

      return yield* decodeCredentials(response);
    }),

    fetchSchedule: Effect.fn("MyDuClient.fetchSchedule")(function* <E>({
      credentials: initial,
      settings,
      onCredentials,
    }: {
      readonly credentials: Credentials;
      readonly settings: ScheduleSettings;
      readonly onCredentials: (credentials: Credentials | null) => Effect.Effect<void, E>;
    }) {
      let credentials = initial;

      // Old credentials stop working as soon as My DU issues new ones, so an interruption must
      // not come between the two.
      const refresh = Effect.uninterruptible(
        Effect.gen(function* () {
          const response = yield* send(
            HttpClientRequest.bodyJsonUnsafe(HttpClientRequest.post("/auth/refresh"), {}),
            credentials,
          );

          if (response.status === 401 || response.status === 403) {
            yield* onCredentials(null);

            return yield* new MyDuRequestError({ reason: "credentialsRejected" });
          }

          if (!isOk(response)) {
            return yield* new MyDuRequestError({
              reason: "refreshFailed",
              status: response.status,
            });
          }

          credentials = yield* decodeCredentials(response);
          yield* onCredentials(credentials);
        }),
      );

      const request = Effect.fn(function* (request: HttpClientRequest.HttpClientRequest) {
        const response = yield* send(request, credentials);

        if (response.status !== 401) {
          return response;
        }

        yield* refresh;

        return yield* send(request, credentials);
      });

      const ok = (response: HttpClientResponse.HttpClientResponse) =>
        isOk(response)
          ? Effect.succeed(response)
          : Effect.fail(new MyDuRequestError({ reason: "status", status: response.status }));

      const { value: weeks } = yield* request(
        HttpClientRequest.get(
          `/admin/client/settings/${settings.term === -1 ? "add_term_week_count" : "term_week_count"}`,
        ),
      ).pipe(Effect.flatMap(ok), Effect.flatMap(decode(TermLength)));

      const items: Array<ScheduleItem> = [];

      for (let week = 1; week <= weeks; week++) {
        const response = yield* request(
          HttpClientRequest.bodyJsonUnsafe(
            HttpClientRequest.post("/edu-process/classSchedule/student/me/search"),
            {
              filters: [
                { id: "studyYear", value: String(settings.studyYear) },
                { id: "term", value: String(settings.term) },
                { id: "weekNumber", value: String(week) },
              ],
              start: 0,
              size: 100,
            },
          ),
        );

        // An unpublished week has no classes, e.g. after a student's courses are closed. The only
        // signal is the reply text (requested with lang=en).
        if (response.status === 400 && /not been published/i.test(yield* bodyText(response))) {
          continue;
        }

        const data = yield* ok(response).pipe(Effect.flatMap(decode(ScheduleWeek)));

        items.push(
          ...(yield* Effect.try({
            try: () => normalizeWeek(data, settings, week),
            catch: (cause) => unexpected(cause instanceof Error ? cause.message : "an odd week"),
          })),
        );
      }

      return items;
    }),
  });
});

export const layer = Layer.effect(MyDuClient, make);
