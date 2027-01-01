import { MoodleError } from "@heresy/contracts/moodle";
import type { DeadlineEvent, MoodleCalendar, MoodleEvent } from "@heresy/contracts/moodle";
import { moodleToDeadlineEvents } from "@heresy/shared/moodle/deadlines";
import * as Context from "effect/Context";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import type { DatabaseError } from "../persistence/Database.ts";
import * as Users from "../persistence/Users.ts";
import { parseMoodleFeed, validateMoodleUrl } from "./feed.ts";

/** A calendar export that could not be read. For the logs: it says why, never the URL. */
export class MoodleFeedError extends Schema.TaggedError<MoodleFeedError>()("MoodleFeedError", {
  reason: Schema.Literals(["request", "status", "tooLarge", "content"]),
  detail: Schema.optional(Schema.String),
}) {
  override get message() {
    return `Could not read a Moodle calendar: ${this.detail ?? this.reason}`;
  }
}

/** Only the export URL is stored; the web calendar and the bot read live events. */
export class Moodle extends Context.Service<
  Moodle,
  {
    readonly read: (userId: number) => Effect.Effect<MoodleCalendar, MoodleError | DatabaseError>;
    /** Saves the URL only after its feed loads, so a typo never replaces a working connection. */
    readonly connect: (
      userId: number,
      url: string,
    ) => Effect.Effect<MoodleCalendar, MoodleError | DatabaseError>;
    readonly disconnect: (userId: number) => Effect.Effect<MoodleCalendar, DatabaseError>;
    readonly fetchDeadlines: (
      calendarUrl: string,
    ) => Effect.Effect<ReadonlyArray<DeadlineEvent>, MoodleFeedError>;
  }
>()("@heresy/server/moodle/Moodle") {}

const MAX_FEED_BYTES = 1_500_000;

const disconnected: MoodleCalendar = { connected: false, events: [], fetchedAt: null };

const make = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;
  const users = yield* Users.Users;

  const fetchFeed = Effect.fn("Moodle.fetchFeed")(
    function* (url: string) {
      const response = yield* client.get(url, { accept: "text/calendar" });

      if (response.status < 200 || response.status >= 300) {
        return yield* new MoodleFeedError({
          reason: "status",
          detail: `status ${response.status}`,
        });
      }

      const decoder = new TextDecoder();

      const { text } = yield* response.stream.pipe(
        Stream.runFoldEffect(
          () => ({ bytes: 0, text: "" }),
          (feed, chunk) => {
            const bytes = feed.bytes + chunk.byteLength;

            return bytes > MAX_FEED_BYTES
              ? Effect.fail(new MoodleFeedError({ reason: "tooLarge" }))
              : Effect.succeed({
                  bytes,
                  text: feed.text + decoder.decode(chunk, { stream: true }),
                });
          },
        ),
      );

      return yield* Effect.try({
        try: (): ReadonlyArray<MoodleEvent> => parseMoodleFeed(text + decoder.decode()),
        catch: (cause) =>
          new MoodleFeedError({
            reason: "content",
            detail: cause instanceof Error ? cause.message : undefined,
          }),
      });
    },
    Effect.scoped,
    Effect.timeout("20 seconds"),
    Effect.catchTags({
      // The request holds the export URL, which works as a password.
      HttpClientError: () => Effect.fail(new MoodleFeedError({ reason: "request" })),
      TimeoutError: () =>
        Effect.fail(new MoodleFeedError({ reason: "request", detail: "it took too long" })),
    }),
    // Moodle answers a wrong token with a redirect to its login page.
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  );

  const load = (url: string, reason: MoodleError["reason"]) =>
    Effect.gen(function* () {
      const events = yield* fetchFeed(url);

      return { connected: true, events, fetchedAt: yield* Clock.currentTimeMillis };
    }).pipe(
      Effect.tapError((error) => Effect.logWarning(error.message)),
      Effect.mapError(() => new MoodleError({ reason })),
    );

  return Moodle.of({
    read: Effect.fn("Moodle.read")(function* (userId) {
      const user = yield* users.findById(userId);

      // Never turn a failed fetch into an empty feed: it would read as "no deadlines".
      return user?.moodleCalendarUrl
        ? yield* load(user.moodleCalendarUrl, "unavailable")
        : disconnected;
    }),

    connect: Effect.fn("Moodle.connect")(function* (userId, input) {
      const url = validateMoodleUrl(input);

      if (url === undefined) {
        return yield* new MoodleError({ reason: "invalidUrl" });
      }

      const calendar = yield* load(url, "rejected");

      yield* users.update(userId, { moodleCalendarUrl: url });

      return calendar;
    }),

    disconnect: Effect.fn("Moodle.disconnect")(function* (userId) {
      yield* users.update(userId, { moodleCalendarUrl: null });

      return disconnected;
    }),

    fetchDeadlines: (calendarUrl) => Effect.map(fetchFeed(calendarUrl), moodleToDeadlineEvents),
  });
});

export const layer = Layer.effect(Moodle, make);
