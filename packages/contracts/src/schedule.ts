import * as Schema from "effect/Schema";

export const ScheduleItem = Schema.Struct({
  id: Schema.String,
  // Local date and time in Asia/Almaty, never an indefinitely repeating weekday.
  start: Schema.String,
  end: Schema.String,
  courseName: Schema.String,
  location: Schema.String,
  isOnline: Schema.Boolean,
  teacher: Schema.String,
  type: Schema.NullOr(Schema.Literals(["lecture", "practice"])),
  lessonType: Schema.String,
});

export type ScheduleItem = typeof ScheduleItem.Type;

const CourseName = Schema.String.check(Schema.isMaxLength(500));

// ─── The bot's class filters, stored on the user ─────────────────────────────

export const CourseScheduleFilters = Schema.Struct({
  lecture: Schema.Boolean,
  practice: Schema.Boolean,
  online: Schema.Boolean,
  offline: Schema.Boolean,
});

export type CourseScheduleFilters = typeof CourseScheduleFilters.Type;

export const ScheduleFilters = Schema.Struct({
  eventTypes: Schema.Struct({
    lecture: Schema.Boolean,
    practice: Schema.Boolean,
    learn: Schema.Boolean,
  }),
  eventFormats: Schema.Struct({ online: Schema.Boolean, offline: Schema.Boolean }),
  courses: Schema.optional(Schema.Record(CourseName, CourseScheduleFilters)),
  combineAdjacentPairs: Schema.optional(Schema.Boolean),
});

export type ScheduleFilters = typeof ScheduleFilters.Type;

// ─── The web calendar's filters, stored with an iCal subscription ────────────

export const CourseFilter = Schema.Struct({
  enabled: Schema.Boolean,
  ...CourseScheduleFilters.fields,
});

export type CourseFilter = typeof CourseFilter.Type;

const IsoDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
);

/** Moodle filters stay in the browser; the iCal feed only has classes. */
export const CalendarFilter = Schema.Struct({
  classes: Schema.optional(Schema.Boolean),
  courses: Schema.Record(CourseName, CourseFilter),
  ical: Schema.optional(
    Schema.Struct({
      combineAdjacentPairs: Schema.optional(Schema.Boolean),
      startDate: Schema.optional(IsoDate),
      endDate: Schema.optional(IsoDate),
    }),
  ),
});

export type CalendarFilter = typeof CalendarFilter.Type;

/** The public feed's address and the filters it was saved with. */
export const IcalSubscription = Schema.Struct({ url: Schema.String, filters: CalendarFilter });

export type IcalSubscription = typeof IcalSubscription.Type;

export class SubscriptionNotFound extends Schema.TaggedError<SubscriptionNotFound>()(
  "SubscriptionNotFound",
  {},
) {
  override get message() {
    return "Generate a subscription link first.";
  }
}
