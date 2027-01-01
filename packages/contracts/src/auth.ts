import * as Context from "effect/Context";
import * as RpcMiddleware from "effect/rpc/RpcMiddleware";
import * as Schema from "effect/Schema";

/** The call has no valid session, or does not come from the bot. */
export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {
  override get message() {
    return "Sign in to continue.";
  }
}

/** The Telegram user the bot acts for has no account, so the bot offers setup instead. */
export class NotRegistered extends Schema.TaggedError<NotRegistered>()("NotRegistered", {}) {
  override get message() {
    return "Set up Remoodle in the bot first.";
  }
}

/** Anything unexpected. The server logs the cause; clients only learn that it happened. */
export class ServerFailure extends Schema.TaggedError<ServerFailure>()("ServerFailure", {}) {
  override get message() {
    return "Something went wrong. Please try again.";
  }
}

/** The user a call is made for. */
export class CurrentUser extends Context.Service<CurrentUser, { readonly id: number }>()(
  "@heresy/contracts/auth/CurrentUser",
) {}

/** Names the Telegram user the bot acts for, next to its secret. */
export const TELEGRAM_ID_HEADER = "x-telegram-id";

/**
 * Two kinds of clients call the server, never browsers, so no call needs CSRF defence. The
 * calendar's server forwards the session token from its own httpOnly cookie:
 *   Authorization: Bearer <session token>
 * The Telegram bot acts for whoever sent the update:
 *   Authorization: Bot <BOT_API_SECRET>
 *   X-Telegram-Id: <telegram user id>
 */
export class UserAuthorization extends RpcMiddleware.Service<
  UserAuthorization,
  { provides: CurrentUser }
>()("@heresy/contracts/auth/UserAuthorization", {
  error: Schema.Union([Unauthorized, NotRegistered]),
}) {}

/** Admits only the bot, which alone can vouch for a Telegram profile. */
export class BotAuthorization extends RpcMiddleware.Service<BotAuthorization>()(
  "@heresy/contracts/auth/BotAuthorization",
  { error: Unauthorized },
) {}

/** Logs defects and answers them with `ServerFailure`, so no internals reach a client. */
export class FailureReporting extends RpcMiddleware.Service<FailureReporting>()(
  "@heresy/contracts/auth/FailureReporting",
  { error: ServerFailure },
) {}

/** The signed-in user, or `null`, plus the bot links the calendar points to. */
export const Session = Schema.Struct({
  user: Schema.NullOr(
    Schema.Struct({
      name: Schema.NullOr(Schema.String),
      username: Schema.NullOr(Schema.String),
      telegramId: Schema.Number,
    }),
  ),
  links: Schema.Struct({ bot: Schema.String, myDu: Schema.String, moodle: Schema.String }),
});

export type Session = typeof Session.Type;

export const SignIn = Schema.Struct({
  // Redeems the approval. The caller keeps it; only the code in `url` travels through Telegram.
  pollSecret: Schema.String,
  url: Schema.String,
  expiresAt: Schema.Number,
});

export const SignInStatus = Schema.Union([
  Schema.Struct({ status: Schema.Literal("expired") }),
  Schema.Struct({ status: Schema.Literal("pending") }),
  Schema.Struct({
    status: Schema.Literal("approved"),
    token: Schema.String,
    expiresAt: Schema.Number,
  }),
]);

export const SignInSecret = Schema.String.check(Schema.isBetweenLength(1, 64));
