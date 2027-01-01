import { ChatUnreachable, TelegramUnavailable } from "@heresy/contracts/bot-rpcs";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as BotConfig from "./config.ts";
import * as RemoodleServer from "./RemoodleServer.ts";
import * as Telegram from "./Telegram.ts";

const layerConfig = Layer.succeed(BotConfig.BotConfig, {
  telegramToken: Redacted.make("1:test"),
  port: 0,
  serverUrl: "http://localhost:0",
  secret: Redacted.make("test-secret"),
  calendarUrl: "http://localhost:0",
  roomPhotosUrl: "http://localhost:0",
});

/** Sends a notification through a Telegram that answers with `status`. */
const notify = (status: number, description: string) =>
  Effect.flatMap(Telegram.Telegram, (telegram) =>
    telegram.notify(42, { kind: "digest", items: [] }),
  ).pipe(
    Effect.provide(
      Telegram.layerWith({
        fetch: () => Promise.resolve(Response.json({ ok: false, error_code: status, description })),
      }).pipe(
        Layer.provide(
          Layer.succeed(RemoodleServer.RemoodleServer, {
            callAs: () => Effect.die("Notifying needs no server"),
          }),
        ),
        Layer.provide(layerConfig),
      ),
    ),
    Effect.flip,
  );

// The server repeats the second kind until it succeeds or the notification expires.
it.effect("tells a chat that is gone from a Telegram that is down", () =>
  Effect.gen(function* () {
    const blocked = "Forbidden: bot was blocked by the user";

    assert.deepStrictEqual(
      yield* notify(403, blocked),
      new ChatUnreachable({ description: blocked }),
    );
    assert.instanceOf(yield* notify(429, "Too Many Requests"), TelegramUnavailable);
    assert.instanceOf(yield* notify(502, "Bad Gateway"), TelegramUnavailable);
  }),
);
