import { BOT_RPC_PATH, TelegramBotRpcs, TelegramUnavailable } from "@heresy/contracts/bot-rpcs";
import type { ChatUnreachable, Notification } from "@heresy/contracts/bot-rpcs";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as RpcClient from "effect/rpc/RpcClient";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import * as ServerConfig from "../config.ts";

/** The bot's process, which renders and sends what the server has to tell. */
export class TelegramBot extends Context.Service<
  TelegramBot,
  {
    readonly send: (
      chatId: number,
      notification: Notification,
    ) => Effect.Effect<void, ChatUnreachable | TelegramUnavailable>;
  }
>()("@heresy/server/notifications/TelegramBot") {}

const make = Effect.gen(function* () {
  const client = yield* RpcClient.make(TelegramBotRpcs);

  // A bot that restarts or misbehaves is as temporary as Telegram being down.
  const unavailable = (description: string) =>
    Effect.fail(new TelegramUnavailable({ description }));

  return TelegramBot.of({
    send: (chatId, notification) =>
      client.sendNotification({ chatId, notification }).pipe(
        Effect.timeout("1 minute"),
        Effect.catchTags({
          RpcClientError: () => unavailable("the bot did not answer"),
          TimeoutError: () => unavailable("the bot took too long"),
          Unauthorized: () => unavailable("the bot has another BOT_API_SECRET"),
        }),
        Effect.catchDefect(() => unavailable("the bot failed")),
      ),
  });
});

const layerProtocol = Layer.unwrap(
  Effect.map(ServerConfig.ServerConfig, ({ botUrl, botSecret }) =>
    RpcClient.layerProtocolHttp({
      url: `${botUrl}${BOT_RPC_PATH}`,
      transformClient: HttpClient.mapRequest(
        HttpClientRequest.setHeader("authorization", `Bot ${Redacted.value(botSecret)}`),
      ),
    }),
  ),
).pipe(Layer.provide(RpcSerialization.layerJson));

export const layer = Layer.effect(TelegramBot, make).pipe(Layer.provide(layerProtocol));
