import { SERVER_RPC_PATH, ServerRpcs } from "@heresy/contracts/server-rpcs";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as RpcClient from "effect/rpc/RpcClient";
import type { RpcClientError } from "effect/rpc/RpcClientError";
import * as RpcSerialization from "effect/rpc/RpcSerialization";

export type ServerClient = RpcClient.FromGroup<typeof ServerRpcs, RpcClientError>;

// Read per request: Workers inject `vars` at request time, so a module-scope read is undefined.
function apiUrl() {
  const url = process.env.API_URL;

  if (!url) {
    throw new Error("API_URL is not configured.");
  }

  return url;
}

const UNREACHABLE = "Could not reach Remoodle. Try again.";

function userMessage(error: { readonly _tag: string; readonly message: string }) {
  return error._tag === "RpcClientError" ? UNREACHABLE : error.message;
}

/**
 * Calls the remoodle server with the session token as a bearer credential. Workers may not share
 * connections between requests, so each call gets its own client.
 *
 * Every error of `ServerRpcs` has a message for the user, which survives server function
 * serialization to the browser; anything else becomes a generic one.
 */
export function callServer<A, E extends { readonly _tag: string; readonly message: string }>(
  token: string | undefined,
  use: (server: ServerClient) => Effect.Effect<A, E | RpcClientError>,
) {
  const layerProtocol = RpcClient.layerProtocolHttp({
    url: `${apiUrl()}${SERVER_RPC_PATH}`,
    transformClient: token
      ? HttpClient.mapRequest(HttpClientRequest.bearerToken(token))
      : undefined,
  }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerJson]));

  return RpcClient.make(ServerRpcs).pipe(
    Effect.flatMap(use),
    Effect.scoped,
    Effect.provide(layerProtocol),
    Effect.mapError((error) => new Error(userMessage(error), { cause: error })),
    Effect.catchDefect((cause) => Effect.fail(new Error(UNREACHABLE, { cause }))),
    Effect.runPromise,
  );
}
