import { CurrentUser, FailureReporting, ServerFailure } from "@heresy/contracts/auth";
import { START_PAYLOADS } from "@heresy/contracts/bot-rpcs";
import { SERVER_RPC_PATH, ServerRpcs } from "@heresy/contracts/server-rpcs";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import * as RpcServer from "effect/rpc/RpcServer";
import * as Accounts from "./accounts/Accounts.ts";
import * as Authorization from "./auth/authorization.ts";
import * as SignIn from "./auth/SignIn.ts";
import * as ServerConfig from "./config.ts";
import * as Ical from "./ical/Ical.ts";
import * as Moodle from "./moodle/Moodle.ts";
import * as MyDu from "./my-du/MyDu.ts";
import type { DatabaseError } from "./persistence/Database.ts";

/** Nobody can act on a failed query, so it goes to `FailureReporting` as a defect. */
const orFail = <A, E, R>(effect: Effect.Effect<A, E | DatabaseError, R>) =>
  Effect.catchTag(effect, "DatabaseError", (error) => Effect.die(error));

/** Serves a call for the user it was made for. */
const asUser = <A, E, R>(use: (userId: number) => Effect.Effect<A, E | DatabaseError, R>) =>
  orFail(Effect.flatMap(CurrentUser, ({ id }) => use(id)));

export const layerHandlers = ServerRpcs.toLayer(
  Effect.gen(function* () {
    const { botLink } = yield* ServerConfig.ServerConfig;
    const accounts = yield* Accounts.Accounts;
    const signIn = yield* SignIn.SignIn;
    const myDu = yield* MyDu.MyDu;
    const moodle = yield* Moodle.Moodle;
    const ical = yield* Ical.Ical;

    return ServerRpcs.of({
      getSession: Effect.fnUntraced(function* (_, { headers }) {
        const token = Authorization.sessionToken(headers);
        const user = token === undefined ? undefined : yield* orFail(signIn.findUser(token));

        return {
          user: user
            ? { name: user.name, username: user.username, telegramId: user.telegramId }
            : null,
          // Connections are managed in the bot too; the calendar links to these screens.
          links: {
            bot: botLink,
            myDu: `${botLink}?start=${START_PAYLOADS.myDu}`,
            moodle: `${botLink}?start=${START_PAYLOADS.moodle}`,
          },
        };
      }),
      startSignIn: () => orFail(signIn.start),
      pollSignIn: ({ pollSecret }) => orFail(signIn.poll(pollSecret)),
      signOut: (_, { headers }) => {
        const token = Authorization.sessionToken(headers);

        return token === undefined ? Effect.void : orFail(signIn.end(token));
      },

      registerUser: (profile) => orFail(accounts.register(profile)),
      approveSignIn: ({ code, profile }) => orFail(signIn.approve(code, profile)),

      getAccount: () => asUser(accounts.get),
      updateAccount: (settings) => asUser((userId) => accounts.update(userId, settings)),
      deleteAccount: () => asUser(accounts.remove),

      getSchedule: () => asUser(myDu.read),
      startMyDuSignIn: () => asUser(myDu.startSignIn),
      connectMyDu: ({ callbackUrl, ...period }) =>
        asUser((userId) => myDu.connect(userId, callbackUrl, period)),
      changeMyDuPeriod: (period) => asUser((userId) => myDu.changePeriod(userId, period)),
      syncMyDu: () => asUser(myDu.requestSync),
      disconnectMyDu: () => asUser(myDu.disconnect),

      getMoodleCalendar: () => asUser(moodle.read),
      connectMoodle: ({ url }) => asUser((userId) => moodle.connect(userId, url)),
      disconnectMoodle: () => asUser(moodle.disconnect),

      getIcalSubscription: () => asUser(ical.getSubscription),
      createIcalSubscription: ({ filters }) =>
        asUser((userId) => ical.createSubscription(userId, filters)),
      updateIcalSubscription: ({ filters }) =>
        asUser((userId) => ical.updateSubscription(userId, filters)),
    });
  }),
);

export const layerFailureReporting = Layer.succeed(FailureReporting, (effect, { rpc }) =>
  effect.pipe(
    Effect.catchCauseIf(Cause.hasDies, (cause) =>
      Effect.logError("A call failed", cause).pipe(
        Effect.andThen(Effect.fail(new ServerFailure({}))),
      ),
    ),
    Effect.annotateLogs({ rpc: rpc._tag }),
  ),
);

/** `ServerRpcs` over HTTP, for the web calendar's server and the Telegram bot. */
export const layer = RpcServer.layerHttp({
  group: ServerRpcs,
  path: SERVER_RPC_PATH,
  protocol: "http",
}).pipe(
  Layer.provide([
    layerHandlers,
    Authorization.layer,
    layerFailureReporting,
    RpcSerialization.layerJson,
  ]),
);
