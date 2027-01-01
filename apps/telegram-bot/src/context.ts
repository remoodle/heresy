import type { HydrateFlavor } from "@grammyjs/hydrate";
import type { MyDuPeriod, MyDuTerm } from "@heresy/contracts/my-du";
import type * as Effect from "effect/Effect";
import type { Context as GrammyContext, SessionFlavor } from "grammy";
import type { ServerClient } from "./RemoodleServer.ts";

export type SessionData = {
  awaitingMoodleCalendarUrl?: boolean;
  awaitingClassReminderMinutes?: boolean;
  awaitingDigestTime?: boolean;
  // My DU setup asks for the period first: the sign-in code in the pasted link expires within minutes.
  myDuSetup?: { step: "week_start"; term: MyDuTerm } | { step: "link"; period: MyDuPeriod };
};

export type BotFlavor = {
  /**
   * Calls the server for the sender of the update. grammY's handlers are promises, so this is
   * where they meet Effect: the promise rejects with the call's error.
   */
  callServer: <A, E>(use: (server: ServerClient) => Effect.Effect<A, E>) => Promise<A>;
  /** Public origins the messages link to. */
  links: { readonly calendar: string; readonly roomPhotos: string };
};

export type Context = HydrateFlavor<GrammyContext & SessionFlavor<SessionData> & BotFlavor>;
