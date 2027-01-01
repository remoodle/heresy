import * as Effect from "effect/Effect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Layer from "effect/Layer";
import * as Ical from "./ical/Ical.ts";

// What is not a call of `ServerRpcs`: a health check, and feeds that calendar apps read.

const layerHealth = HttpRouter.add("GET", "/health", HttpServerResponse.jsonUnsafe({ ok: true }));

const layerIcal = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const ical = yield* Ical.Ical;

    yield* router.add(
      "GET",
      "/api/ical/:token",
      Effect.gen(function* () {
        const { token = "" } = yield* HttpRouter.params;

        return HttpServerResponse.text(yield* ical.readFeed(token), {
          contentType: "text/calendar; charset=utf-8",
          headers: { "content-disposition": 'inline; filename="calendar.ics"' },
        });
      }).pipe(
        Effect.catchTags({
          SubscriptionNotFound: () =>
            Effect.succeed(
              HttpServerResponse.jsonUnsafe({ message: "Token not found" }, { status: 404 }),
            ),
          DatabaseError: (error) =>
            Effect.logError("Could not read an iCal feed", error).pipe(
              Effect.as(HttpServerResponse.empty({ status: 500 })),
            ),
        }),
      ),
      // The token is the feed's only credential.
      { redactedParams: ["token"] },
    );
  }),
);

export const layer = Layer.mergeAll(layerHealth, layerIcal);
