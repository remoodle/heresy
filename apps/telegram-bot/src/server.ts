import type { AccountSettings } from "@heresy/contracts/account";
import { moodleToDeadlineEvents } from "@heresy/shared/moodle/deadlines";
import * as Effect from "effect/Effect";
import type { Context } from "./context.ts";

// What several features ask of the server, always for the sender of the update.

/** The sender's account, or null before they connect anything. */
export const findAccount = (ctx: Context) =>
  ctx.callServer((server) =>
    server.getAccount().pipe(Effect.catchTag("NotRegistered", () => Effect.succeed(null))),
  );

/** Connecting Moodle or My DU is how users register, so those flows create the account. */
export const registerAccount = (ctx: Context & { from: NonNullable<Context["from"]> }) =>
  ctx.callServer((server) => server.registerUser(ctx.from));

export const updateAccount = (ctx: Context, settings: AccountSettings) =>
  ctx.callServer((server) => server.updateAccount(settings));

export async function fetchClasses(ctx: Context) {
  const { events } = await ctx.callServer((server) => server.getSchedule());

  return events;
}

/** Fails when Moodle cannot be reached; an unconnected account has no deadlines. */
export async function fetchDeadlines(ctx: Context) {
  const { events } = await ctx.callServer((server) => server.getMoodleCalendar());

  return moodleToDeadlineEvents(events);
}
