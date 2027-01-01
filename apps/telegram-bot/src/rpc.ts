import { BotAuthorization, Unauthorized } from "@heresy/contracts/auth";
import { BOT_RPC_PATH, TelegramBotRpcs } from "@heresy/contracts/bot-rpcs";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import * as RpcServer from "effect/rpc/RpcServer";
import * as BotConfig from "./config.ts";
import { secretsMatch } from "./secrets.ts";
import * as Telegram from "./Telegram.ts";

const layerHandlers = TelegramBotRpcs.toLayer(
  Effect.map(Telegram.Telegram, ({ notify }) =>
    TelegramBotRpcs.of({
      sendNotification: ({ chatId, notification }) => notify(chatId, notification),
    }),
  ),
);

const layerAuthorization = Layer.effect(
  BotAuthorization,
  Effect.map(BotConfig.BotConfig, ({ secret }) => {
    const expected = `Bot ${Redacted.value(secret)}`;

    return (effect, { headers }) =>
      secretsMatch(headers.authorization ?? "", expected)
        ? effect
        : Effect.fail(new Unauthorized({}));
  }),
);

/** `TelegramBotRpcs` over HTTP, for the server. */
export const layer = RpcServer.layerHttp({
  group: TelegramBotRpcs,
  path: BOT_RPC_PATH,
  protocol: "http",
}).pipe(Layer.provide([layerHandlers, layerAuthorization, RpcSerialization.layerJson]));
