import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";
import * as Schema from "effect/Schema";
import { BotAuthorization } from "./auth.ts";
import { DeadlineEvent } from "./moodle.ts";
import { ScheduleItem } from "./schedule.ts";

/** Where the bot answers `TelegramBotRpcs`, over HTTP as JSON. */
export const BOT_RPC_PATH = "/rpc";

// `/start` payloads. The web calendar sends users to the bot for everything it cannot do itself.
export const START_PAYLOADS = { myDu: "my_du", moodle: "moodle", loginPrefix: "login_" } as const;

/** What to tell a user. The server decides who and when; the bot owns the texts. */
export const Notification = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("deadlines"), events: Schema.Array(DeadlineEvent) }),
  Schema.Struct({
    kind: Schema.Literal("classes"),
    // When the first class starts, so the text stays right when the delivery was delayed.
    startsAt: Schema.Number,
    items: Schema.Array(ScheduleItem),
  }),
  // Today's classes, with weekday times from `toWeeklySchedule`.
  Schema.Struct({ kind: Schema.Literal("digest"), items: Schema.Array(ScheduleItem) }),
]);

export type Notification = typeof Notification.Type;

/** Telegram refused the message for good, e.g. because the user blocked the bot. */
export class ChatUnreachable extends Schema.TaggedError<ChatUnreachable>()("ChatUnreachable", {
  description: Schema.String,
}) {
  override get message() {
    return `Telegram refused the message: ${this.description}`;
  }
}

/** Telegram could not take the message now; the same call can succeed later. */
export class TelegramUnavailable extends Schema.TaggedError<TelegramUnavailable>()(
  "TelegramUnavailable",
  { description: Schema.String },
) {
  override get message() {
    return `Telegram is unavailable: ${this.description}`;
  }
}

/** What the server calls on the bot. */
export class TelegramBotRpcs extends RpcGroup.make(
  Rpc.make("sendNotification", {
    payload: { chatId: Schema.Number, notification: Notification },
    error: Schema.Union([ChatUnreachable, TelegramUnavailable]),
  }),
).middleware(BotAuthorization) {}
