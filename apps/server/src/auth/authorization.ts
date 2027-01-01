import {
  BotAuthorization,
  CurrentUser,
  NotRegistered,
  TELEGRAM_ID_HEADER,
  Unauthorized,
  UserAuthorization,
} from "@heresy/contracts/auth";
import * as Effect from "effect/Effect";
import type * as Headers from "effect/http/Headers";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as ServerConfig from "../config.ts";
import { secretsMatch } from "../crypto.ts";
import * as Users from "../persistence/Users.ts";
import * as SignIn from "./SignIn.ts";

const credentials = (headers: Headers.Headers, scheme: "Bearer" | "Bot") => {
  const header = headers.authorization;

  return header?.startsWith(`${scheme} `) ? header.slice(scheme.length + 1) : undefined;
};

export const sessionToken = (headers: Headers.Headers) => credentials(headers, "Bearer");

const makeIsBot = Effect.map(ServerConfig.ServerConfig, ({ botSecret }) => {
  const expected = Redacted.value(botSecret);

  return (headers: Headers.Headers) => {
    const secret = credentials(headers, "Bot");

    return secret !== undefined && secretsMatch(secret, expected);
  };
});

const layerBot = Layer.effect(
  BotAuthorization,
  Effect.map(
    makeIsBot,
    (isBot) =>
      (effect, { headers }) =>
        isBot(headers) ? effect : Effect.fail(new Unauthorized({})),
  ),
);

const layerUser = Layer.effect(
  UserAuthorization,
  Effect.gen(function* () {
    const isBot = yield* makeIsBot;
    const signIn = yield* SignIn.SignIn;
    const users = yield* Users.Users;

    const findUserId = Effect.fn("UserAuthorization.findUserId")(
      function* (headers: Headers.Headers) {
        if (isBot(headers)) {
          const telegramId = Number(headers[TELEGRAM_ID_HEADER]);

          if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
            return yield* new Unauthorized({});
          }

          const user = yield* users.findByTelegramId(telegramId);

          return user ? user.id : yield* new NotRegistered({});
        }

        const token = sessionToken(headers);
        const user = token === undefined ? undefined : yield* signIn.findUser(token);

        return user ? user.id : yield* new Unauthorized({});
      },
      // `FailureReporting` answers defects; a failed lookup is not the caller's fault.
      Effect.catchTag("DatabaseError", Effect.die),
    );

    return (effect, { headers }) =>
      Effect.flatMap(findUserId(headers), (id) =>
        effect.pipe(
          Effect.provideService(CurrentUser, { id }),
          Effect.annotateLogs({ userId: id }),
        ),
      );
  }),
);

export const layer = Layer.mergeAll(layerBot, layerUser);
