import { createMiddleware } from "@tanstack/react-start";
import type * as Effect from "effect/Effect";
import type { RpcClientError } from "effect/rpc/RpcClientError";
import { callServer } from "./remoodle.server";
import type { ServerClient } from "./remoodle.server";
import { readSessionToken } from "./session.server";

/**
 * The data boundary for every private server function. Route guards only shape navigation;
 * this rejects direct calls without a session before any request reaches the server.
 */
export const sessionMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const token = readSessionToken();

  if (!token) {
    throw new Error("Sign in to continue.");
  }

  return next({
    context: {
      /** Calls the server as the signed-in user. */
      call: <A, E extends { readonly _tag: string; readonly message: string }>(
        use: (server: ServerClient) => Effect.Effect<A, E | RpcClientError>,
      ) => callServer(token, use),
    },
  });
});
