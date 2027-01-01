import { createServerFn } from "@tanstack/react-start";
import { callServer } from "./remoodle.server";
import {
  clearSessionToken,
  clearSignInSecret,
  readSessionToken,
  readSignInSecret,
  writeSessionToken,
  writeSignInSecret,
} from "./session.server";

/** The signed-in user, or `null`, plus the bot links the calendar points to. */
export const getSession = createServerFn({ method: "GET" }).handler(async () => {
  const token = readSessionToken();
  const session = await callServer(token, (server) => server.getSession());

  // An expired or revoked token is useless; drop it so later requests skip the round trip.
  if (token && !session.user) {
    clearSessionToken();
  }

  return session;
});

/**
 * Starts a Telegram sign-in. Only the deep link goes to the browser; the secret that redeems
 * the approval stays in an httpOnly cookie, so a script on the page can never claim the session.
 */
export const startSignIn = createServerFn({ method: "POST" }).handler(async () => {
  const { pollSecret, url, expiresAt } = await callServer(undefined, (server) =>
    server.startSignIn(),
  );

  writeSignInSecret(pollSecret, expiresAt);

  return { url, expiresAt };
});

export const pollSignIn = createServerFn({ method: "POST" }).handler(async () => {
  const pollSecret = readSignInSecret();

  if (!pollSecret) {
    return { status: "expired" as const };
  }

  const result = await callServer(undefined, (server) => server.pollSignIn({ pollSecret }));

  if (result.status !== "approved") {
    if (result.status === "expired") {
      clearSignInSecret();
    }

    return { status: result.status };
  }

  // Rotate: a session that existed before this sign-in must not outlive it.
  const previous = readSessionToken();

  if (previous) {
    await callServer(previous, (server) => server.signOut()).catch(() => {});
  }

  clearSignInSecret();
  writeSessionToken(result.token, result.expiresAt);

  return { status: result.status };
});

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const token = readSessionToken();

  clearSessionToken();

  if (token) {
    await callServer(token, (server) => server.signOut());
  }

  return { ok: true };
});
