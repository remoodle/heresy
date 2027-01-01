import * as Schema from "effect/Schema";
import { ScheduleItem } from "./schedule.ts";

export const MY_DU_TERMS = [1, 2, 3, -1] as const;

// -1 is My DU's id for "Additional period 1".
export const MyDuTerm = Schema.Literals(MY_DU_TERMS);

export type MyDuTerm = typeof MyDuTerm.Type;

const isMonday = Schema.makeFilter<string>((value) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : undefined;

  return (
    (date !== undefined &&
      !Number.isNaN(date.getTime()) &&
      date.toISOString().startsWith(value) &&
      date.getUTCDay() === 1) ||
    "Teaching week 1 must start on a Monday"
  );
});

export const MyDuPeriod = Schema.Struct({
  term: MyDuTerm,
  // An ISO date. Teaching week 1 always starts on a Monday.
  firstWeekStart: Schema.String.check(isMonday),
});

export type MyDuPeriod = typeof MyDuPeriod.Type;

export const MyDuConnect = Schema.Struct({
  ...MyDuPeriod.fields,
  callbackUrl: Schema.Trim.check(Schema.isBetweenLength(1, 20_000)),
});

export type MyDuConnect = typeof MyDuConnect.Type;

export const MyDuConnection = Schema.Struct({
  // False once disconnected: saved classes stay, but are no longer updated.
  connected: Schema.Boolean,
  studyYear: Schema.Number,
  term: MyDuTerm,
  firstWeekStart: Schema.String,
  lastSyncedAt: Schema.NullOr(Schema.Number),
  syncError: Schema.NullOr(Schema.String),
});

export const MyDuSchedule = Schema.Struct({
  connection: Schema.NullOr(MyDuConnection),
  events: Schema.Array(ScheduleItem),
});

export type MyDuSchedule = typeof MyDuSchedule.Type;

const myDuMessages = {
  notConnected: "Connect My DU first.",
  disconnected: "Reconnect My DU to change the period.",
  requestExpired: "Your connection request expired. Start sign-in again.",
  requestUsed: "This connection request has already been used.",
  invalidLink: "Paste the full My DU address after signing in.",
  otherLink: "This link does not match your connection request. Start sign-in again.",
  missingCode: "The link has no login code. Finish Microsoft sign-in and copy the final address.",
  // An unreachable My DU never saw the code, so the same link still works.
  unreachable: "Could not reach My DU. Send the same link again in a minute.",
  rejected:
    "My DU did not accept this link. Each link works once and expires within minutes, so start sign-in again.",
};

/** Its message is for the user. */
export class MyDuError extends Schema.TaggedError<MyDuError>()("MyDuError", {
  reason: Schema.Literals([
    "notConnected",
    "disconnected",
    "requestExpired",
    "requestUsed",
    "invalidLink",
    "otherLink",
    "missingCode",
    "unreachable",
    "rejected",
  ]),
}) {
  override get message() {
    return myDuMessages[this.reason];
  }
}
