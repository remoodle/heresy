import { ChatUnreachable, Notification, TelegramUnavailable } from "@heresy/contracts/bot-rpcs";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as Activity from "effect/workflow/Activity";
import * as Workflow from "effect/workflow/Workflow";
import * as TelegramBot from "./TelegramBot.ts";

/** The news grew old before it could be told. */
class NotificationExpired extends Schema.TaggedError<NotificationExpired>()(
  "NotificationExpired",
  {},
) {
  override get message() {
    return "The notification expired before it could be delivered";
  }
}

/**
 * Tells a user something once. It is stored before it runs, so it survives a restart of the
 * server and waits out a bot or Telegram that is down.
 */
export const DeliverNotification = Workflow.make("DeliverNotification", {
  payload: {
    /** Names what is told to whom: starting it again with the same key does nothing. */
    key: Schema.String,
    userId: Schema.Number,
    chatId: Schema.Number,
    /** When it is no longer worth telling. */
    expiresAt: Schema.Number,
    notification: Notification,
  },
  idempotencyKey: ({ key }) => key,
});

const retryPolicy = Schedule.min([
  Schedule.exponential("5 seconds", 2),
  Schedule.spaced(Duration.minutes(5)),
]);

export const layer = DeliverNotification.toLayer(
  Effect.fn("DeliverNotification")(function* ({ chatId, expiresAt, notification, userId }) {
    yield* Activity.make({
      name: "Send",
      error: Schema.Union([ChatUnreachable, TelegramUnavailable, NotificationExpired]),
      execute: Effect.gen(function* () {
        if ((yield* Clock.currentTimeMillis) >= expiresAt) {
          return yield* new NotificationExpired({});
        }

        const bot = yield* TelegramBot.TelegramBot;

        yield* bot.send(chatId, notification);
        yield* Effect.logInfo("Sent a notification");
      }),
    }).pipe(
      Activity.retry({
        schedule: retryPolicy,
        while: (error) => error._tag === "TelegramUnavailable",
      }),
      Effect.catch((error) =>
        Effect.logWarning("Gave up on a notification").pipe(
          Effect.annotateLogs({ reason: error.message }),
        ),
      ),
      Effect.annotateLogs({ userId, kind: notification.kind }),
    );
  }),
);
