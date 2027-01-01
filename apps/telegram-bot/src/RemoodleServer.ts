import { TELEGRAM_ID_HEADER } from "@heresy/contracts/auth";
import { SERVER_RPC_PATH, ServerRpcs } from "@heresy/contracts/server-rpcs";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as RpcClient from "effect/rpc/RpcClient";
import type { RpcClientError } from "effect/rpc/RpcClientError";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import * as BotConfig from "./config.ts";

export type ServerClient = RpcClient.FromGroup<typeof ServerRpcs, RpcClientError>;

/** The server, which the bot calls on behalf of whoever sent an update. */
export class RemoodleServer extends Context.Service<
  RemoodleServer,
  {
    readonly callAs: <A, E>(
      telegramId: number,
      use: (server: ServerClient) => Effect.Effect<A, E>,
    ) => Effect.Effect<A, E>;
  }
>()("@heresy/telegram-bot/RemoodleServer") {}

const make = Effect.gen(function* () {
  const client = yield* RpcClient.make(ServerRpcs);

  return RemoodleServer.of({
    callAs: (telegramId, use) =>
      use(client).pipe(RpcClient.withHeaders({ [TELEGRAM_ID_HEADER]: String(telegramId) })),
  });
});

const layerProtocol = Layer.unwrap(
  Effect.map(BotConfig.BotConfig, ({ serverUrl, secret }) =>
    RpcClient.layerProtocolHttp({
      url: `${serverUrl}${SERVER_RPC_PATH}`,
      transformClient: HttpClient.mapRequest(
        HttpClientRequest.setHeader("authorization", `Bot ${Redacted.value(secret)}`),
      ),
    }),
  ),
).pipe(Layer.provide(RpcSerialization.layerJson));

export const layer = Layer.effect(RemoodleServer, make).pipe(Layer.provide(layerProtocol));
