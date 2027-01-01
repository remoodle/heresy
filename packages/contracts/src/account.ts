import * as Duration from "effect/Duration";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { ScheduleFilters } from "./schedule.ts";

export const MAX_THRESHOLDS = 10;

export const MAX_CLASS_REMINDER_MINUTES = 240;

// What clients see of a user. The Moodle export URL works as a password, so it never leaves the
// server.
export const Account = Schema.Struct({
  id: Schema.Number,
  telegramId: Schema.Number,
  name: Schema.NullOr(Schema.String),
  username: Schema.NullOr(Schema.String),
  moodleConnected: Schema.Boolean,
  // True once My DU has been connected, even if updates are paused: saved classes stay usable.
  hasSchedule: Schema.Boolean,
  deadlinesEnabled: Schema.Boolean,
  thresholds: Schema.Array(Schema.String),
  scheduleEnabled: Schema.Boolean,
  scheduleReminderOffset: Schema.String,
  digestEnabled: Schema.Boolean,
  digestTime: Schema.String,
  digestWeekdays: Schema.Array(Schema.Number),
  excludedCourses: Schema.Array(Schema.String),
  scheduleFilters: ScheduleFilters,
});

export type Account = typeof Account.Type;

const IsoDuration = Schema.String.check(
  Schema.makeFilter((value) => Option.isSome(Duration.fromIso(value)) || "Not an ISO duration"),
);

const ClassReminderOffset = IsoDuration.check(
  Schema.makeFilter((value) => {
    const minutes = Option.match(Duration.fromIso(value), {
      onNone: () => 0,
      onSome: Duration.toMinutes,
    });

    return (
      (Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_CLASS_REMINDER_MINUTES) ||
      `Class reminders come 1 to ${MAX_CLASS_REMINDER_MINUTES} minutes early`
    );
  }),
);

/** The settings to change; the others stay. */
export const AccountSettings = Schema.Struct({
  deadlinesEnabled: Schema.optionalKey(Schema.Boolean),
  thresholds: Schema.optionalKey(
    Schema.Array(IsoDuration).check(Schema.isMaxLength(MAX_THRESHOLDS)),
  ),
  scheduleEnabled: Schema.optionalKey(Schema.Boolean),
  scheduleReminderOffset: Schema.optionalKey(ClassReminderOffset),
  digestEnabled: Schema.optionalKey(Schema.Boolean),
  digestTime: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/)),
  ),
  // JavaScript weekdays: 0 is Sunday.
  digestWeekdays: Schema.optionalKey(
    Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 }))).check(
      Schema.isMaxLength(7),
      Schema.isUnique(),
    ),
  ),
  excludedCourses: Schema.optionalKey(
    Schema.Array(Schema.String.check(Schema.isMaxLength(500))).check(Schema.isMaxLength(200)),
  ),
  scheduleFilters: Schema.optionalKey(ScheduleFilters),
});

export type AccountSettings = typeof AccountSettings.Type;

/** A Telegram `User`, as the bot receives it. */
export const TelegramProfile = Schema.Struct({
  id: Schema.Int.check(Schema.isGreaterThan(0)),
  first_name: Schema.String.check(Schema.isMaxLength(256)),
  last_name: Schema.optional(Schema.String.check(Schema.isMaxLength(256))),
  username: Schema.optional(Schema.String.check(Schema.isMaxLength(64))),
});

export type TelegramProfile = typeof TelegramProfile.Type;
