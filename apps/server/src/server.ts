import { createServer } from "node:http";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpRouter from "effect/http/HttpRouter";
import * as Layer from "effect/Layer";
import * as Accounts from "./accounts/Accounts.ts";
import * as SignIn from "./auth/SignIn.ts";
import * as ServerConfig from "./config.ts";
import * as Http from "./http.ts";
import * as Ical from "./ical/Ical.ts";
import * as Jobs from "./jobs.ts";
import * as Moodle from "./moodle/Moodle.ts";
import * as MyDu from "./my-du/MyDu.ts";
import * as MyDuClient from "./my-du/MyDuClient.ts";
import * as Reminders from "./notifications/Reminders.ts";
import * as TelegramBot from "./notifications/TelegramBot.ts";
import * as CalendarEvents from "./persistence/CalendarEvents.ts";
import * as Database from "./persistence/Database.ts";
import * as IcalTokens from "./persistence/IcalTokens.ts";
import * as MyDuConnections from "./persistence/MyDuConnections.ts";
import * as SentNotifications from "./persistence/SentNotifications.ts";
import * as Sessions from "./persistence/Sessions.ts";
import * as Users from "./persistence/Users.ts";
import * as Rpc from "./rpc.ts";
import * as ServerLogger from "./serverLogger.ts";

const layerPersistence = Layer.mergeAll(
  Users.layer,
  Sessions.layer,
  MyDuConnections.layer,
  IcalTokens.layer,
  CalendarEvents.layer,
  SentNotifications.layer,
).pipe(Layer.provideMerge(Database.layer));

const layerServices = Layer.mergeAll(SignIn.layer, Ical.layer, Reminders.layer).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Accounts.layer,
      Moodle.layer,
      MyDu.layer.pipe(Layer.provide(MyDuClient.layer)),
      TelegramBot.layer,
    ),
  ),
  Layer.provideMerge(Jobs.layerWorkflowEngine),
  Layer.provideMerge(layerPersistence),
);

const layerRoutes = HttpRouter.serve(Layer.mergeAll(Rpc.layer, Http.layer), {
  // Every call is a POST to one path, and failures are logged where they happen.
  disableLogger: true,
});

/** The whole server but its listener, its configuration and the way out to the internet. */
export const layerApp = Layer.mergeAll(layerRoutes, Jobs.layer).pipe(Layer.provide(layerServices));

const layerHttpServer = Layer.unwrap(
  Effect.map(ServerConfig.ServerConfig, ({ port }) => NodeHttpServer.layer(createServer, { port })),
);

/** One process answers calls and runs the background jobs. */
export const layer = layerApp.pipe(
  Layer.provide([
    layerHttpServer,
    FetchHttpClient.layer,
    NodeServices.layer,
    // The job queue identifies stored messages by their hash.
    NodeCrypto.layerDigest,
  ]),
  Layer.provide(ServerConfig.layer),
  Layer.provide(ServerLogger.layer),
);
