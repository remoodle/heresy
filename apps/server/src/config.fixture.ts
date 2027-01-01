import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as ServerConfig from "./config.ts";

/** An empty database and a bot that is not there. */
export const layerTestConfig = Layer.succeed(ServerConfig.ServerConfig, {
  port: 0,
  publicUrl: "http://localhost:3000",
  databasePath: ":memory:",
  botLink: "https://t.me/test_bot",
  botUrl: "http://localhost:0",
  botSecret: Redacted.make("test-secret"),
  encryptionKey: Redacted.make("test-key"),
});
