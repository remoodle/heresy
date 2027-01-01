import { createServer } from "node:http";
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Layer from "effect/Layer";
import * as BotLogger from "./botLogger.ts";
import * as BotConfig from "./config.ts";
import * as RemoodleServer from "./RemoodleServer.ts";
import * as Rpc from "./rpc.ts";
import * as Telegram from "./Telegram.ts";

const layerHttpServer = Layer.unwrap(
  Effect.map(BotConfig.BotConfig, ({ port }) => NodeHttpServer.layer(createServer, { port })),
);

const layerRoutes = HttpRouter.serve(
  Layer.merge(
    Rpc.layer,
    HttpRouter.add("GET", "/health", HttpServerResponse.jsonUnsafe({ ok: true })),
  ),
  { disableLogger: true },
).pipe(Layer.provide(layerHttpServer));

// One process answers updates and sends the server's notifications. Without either half it is
// useless, so a failure of one ends it and the supervisor restarts it.
Effect.all([Layer.launch(layerRoutes), Effect.flatMap(Telegram.Telegram, ({ run }) => run)], {
  concurrency: "unbounded",
  discard: true,
}).pipe(
  Effect.provide(
    Telegram.layer.pipe(
      Layer.provide(RemoodleServer.layer),
      Layer.provide(FetchHttpClient.layer),
      Layer.provideMerge(BotConfig.layer),
      Layer.provideMerge(BotLogger.layer),
    ),
  ),
  NodeRuntime.runMain,
);
