import type { TelegramProfile } from "@heresy/contracts/account";
import type { SignIn as SignInRequest, SignInStatus } from "@heresy/contracts/auth";
import { START_PAYLOADS } from "@heresy/contracts/bot-rpcs";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Accounts from "../accounts/Accounts.ts";
import * as ServerConfig from "../config.ts";
import { hashToken, randomToken } from "../crypto.ts";
import type { DatabaseError } from "../persistence/Database.ts";
import * as Sessions from "../persistence/Sessions.ts";
import type { User } from "../persistence/Users.ts";

const LOGIN_TTL = Duration.minutes(10);

const SESSION_TTL = Duration.days(30);

/**
 * Web sign-in through Telegram. The browser's side keeps `pollSecret`; only the code in the deep
 * link travels through Telegram. Someone who sees the link can approve it but can never receive
 * the resulting session.
 */
export class SignIn extends Context.Service<
  SignIn,
  {
    readonly start: Effect.Effect<typeof SignInRequest.Type, DatabaseError>;
    /** False when the code is unknown, expired or already approved. */
    readonly approve: (
      code: string,
      profile: TelegramProfile,
    ) => Effect.Effect<boolean, DatabaseError>;
    readonly poll: (pollSecret: string) => Effect.Effect<typeof SignInStatus.Type, DatabaseError>;
    readonly findUser: (token: string) => Effect.Effect<User | undefined, DatabaseError>;
    readonly end: (token: string) => Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/auth/SignIn") {}

const make = Effect.gen(function* () {
  const { botLink } = yield* ServerConfig.ServerConfig;
  const accounts = yield* Accounts.Accounts;
  const sessions = yield* Sessions.Sessions;

  const expiry = (ttl: Duration.Duration) =>
    Effect.map(DateTime.now, (now) => DateTime.toDateUtc(DateTime.addDuration(now, ttl)));

  return SignIn.of({
    start: Effect.gen(function* () {
      // Deep-link payloads allow at most 64 characters of [A-Za-z0-9_-].
      const code = randomToken(24);
      const pollSecret = randomToken();
      const expiresAt = yield* expiry(LOGIN_TTL);

      yield* sessions.createLoginRequest(code, hashToken(pollSecret), expiresAt);

      return {
        pollSecret,
        url: `${botLink}?start=${START_PAYLOADS.loginPrefix}${code}`,
        expiresAt: expiresAt.getTime(),
      };
    }).pipe(Effect.withSpan("SignIn.start")),

    approve: Effect.fn("SignIn.approve")(function* (code, profile) {
      const { id } = yield* accounts.register(profile);

      return yield* sessions.approveLoginRequest(code, id);
    }),

    poll: Effect.fn("SignIn.poll")(function* (pollSecret) {
      const request = yield* sessions.findLoginRequest(hashToken(pollSecret));

      if (!request) {
        return { status: "expired" as const };
      }

      if (request.userId === null) {
        return { status: "pending" as const };
      }

      const userId = yield* sessions.consumeLoginRequest(request.code);

      if (userId === undefined) {
        return { status: "expired" as const };
      }

      const token = randomToken();
      const expiresAt = yield* expiry(SESSION_TTL);

      yield* sessions.create(hashToken(token), userId, expiresAt);

      return { status: "approved" as const, token, expiresAt: expiresAt.getTime() };
    }),

    findUser: (token) => sessions.findUser(hashToken(token)),

    end: (token) => sessions.remove(hashToken(token)),
  });
});

export const layer = Layer.effect(SignIn, make);
