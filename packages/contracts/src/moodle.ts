import * as Schema from "effect/Schema";

export const MoodleEvent = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  description: Schema.String,
  courseName: Schema.String,
  // Wall-clock times in Kazakhstan, or dates when `allDay`.
  start: Schema.String,
  end: Schema.String,
  allDay: Schema.Boolean,
  kind: Schema.Literals(["attendance", "assignment", "other"]),
});

export type MoodleEvent = typeof MoodleEvent.Type;

export const MoodleCalendar = Schema.Struct({
  connected: Schema.Boolean,
  events: Schema.Array(MoodleEvent),
  fetchedAt: Schema.NullOr(Schema.Number),
});

export type MoodleCalendar = typeof MoodleCalendar.Type;

export const MoodleCalendarUrl = Schema.Trim.check(Schema.isBetweenLength(1, 4096));

/** A Moodle event to remind about, which attendance entries are not. */
export const DeadlineEvent = Schema.Struct({
  uid: Schema.String,
  summary: Schema.String,
  timestampMs: Schema.Number,
  courseName: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
});

export type DeadlineEvent = typeof DeadlineEvent.Type;

const moodleMessages = {
  invalidUrl: "Use the calendar export URL from AITU Moodle.",
  rejected: "Could not open this Moodle calendar. Generate a new calendar URL in Moodle.",
  unavailable: "Could not load Moodle events. Try again or send a new calendar URL to the bot.",
};

/** Its message is for the user. */
export class MoodleError extends Schema.TaggedError<MoodleError>()("MoodleError", {
  reason: Schema.Literals(["invalidUrl", "rejected", "unavailable"]),
}) {
  override get message() {
    return moodleMessages[this.reason];
  }
}
