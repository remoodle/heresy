import { Unauthorized, TELEGRAM_ID_HEADER } from "@heresy/contracts/auth";
import { SERVER_RPC_PATH, ServerRpcs } from "@heresy/contracts/server-rpcs";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as RpcClient from "effect/rpc/RpcClient";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import { layerTestConfig } from "./config.fixture.ts";
import * as Server from "./server.ts";

// The test's `HttpClient` already starts every address with the server's.
const layerClient = RpcClient.layerProtocolHttp({
  url: "",
  transformClient: HttpClient.mapRequest(HttpClientRequest.appendUrl(SERVER_RPC_PATH)),
}).pipe(Layer.provide(RpcSerialization.layerJson));

// The real server on a free port, with an empty database.
const layer = Layer.merge(Server.layerApp, layerClient).pipe(
  Layer.provide([NodeHttpServer.layerTest, NodeServices.layer, NodeCrypto.layerDigest]),
  Layer.provide(layerTestConfig),
);

const asBot = (telegramId: number) =>
  RpcClient.withHeaders({
    authorization: "Bot test-secret",
    [TELEGRAM_ID_HEADER]: String(telegramId),
  });

const withToken = (token: string) => RpcClient.withHeaders({ authorization: `Bearer ${token}` });

const profile = { id: 42, first_name: "Ada", last_name: "Lovelace", username: "ada" };

it.layer(layer)("server", (it) => {
  it.effect("hands a web session only to whoever holds the poll secret, once", () =>
    Effect.gen(function* () {
      const server = yield* RpcClient.make(ServerRpcs);
      const { pollSecret, url } = yield* server.startSignIn();
      const code = url.split("login_")[1]!;

      assert.deepStrictEqual(yield* server.pollSignIn({ pollSecret }), { status: "pending" });
      assert.deepStrictEqual(yield* server.pollSignIn({ pollSecret: code }), { status: "expired" });

      const approval = server.approveSignIn({ code, profile });

      assert.deepStrictEqual(yield* Effect.flip(approval), new Unauthorized({}));
      assert.isTrue(yield* approval.pipe(asBot(profile.id)));
      assert.isFalse(yield* approval.pipe(asBot(profile.id)));

      const approved = yield* server.pollSignIn({ pollSecret });

      assert(approved.status === "approved");
      assert.deepStrictEqual(yield* server.pollSignIn({ pollSecret }), { status: "expired" });

      const signedIn = withToken(approved.token);

      assert.strictEqual((yield* server.getAccount().pipe(signedIn)).name, "Ada Lovelace");

      yield* server.signOut().pipe(signedIn);

      assert.deepStrictEqual(
        yield* Effect.flip(server.getAccount().pipe(signedIn)),
        new Unauthorized({}),
      );
    }),
  );

  it.effect("keeps each Telegram user to their own account", () =>
    Effect.gen(function* () {
      const server = yield* RpcClient.make(ServerRpcs);

      yield* server.registerUser({ id: 1, first_name: "One" }).pipe(asBot(1));
      yield* server.registerUser({ id: 2, first_name: "Two" }).pipe(asBot(2));
      yield* server.updateAccount({ excludedCourses: ["Physics"] }).pipe(asBot(1));

      assert.deepStrictEqual((yield* server.getAccount().pipe(asBot(1))).excludedCourses, [
        "Physics",
      ]);
      assert.deepStrictEqual((yield* server.getAccount().pipe(asBot(2))).excludedCourses, []);

      yield* server.deleteAccount().pipe(asBot(1));

      const error = yield* Effect.flip(server.getAccount().pipe(asBot(1)));

      assert.strictEqual(error._tag, "NotRegistered");
    }),
  );
});
