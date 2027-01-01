import * as Schema from "effect/Schema";

// What My DU answers, reduced to what the server reads.

// Goes into a Cookie header.
const Token = Schema.NonEmptyString.check(Schema.isPattern(/^[^\r\n;]+$/));

export const Credentials = Schema.Struct({ access_token: Token, refresh_token: Token });

export type Credentials = typeof Credentials.Type;

const OptionalText = Schema.optional(Schema.NullOr(Schema.String));

const Lesson = Schema.Struct({
  uid: Schema.Int,
  classTime: Schema.Struct({ id: Schema.Int, title: Schema.String }),
  subjectName: Schema.String,
  lessonType: Schema.String,
  online: Schema.Boolean,
  classroom: OptionalText,
  building: OptionalText,
  teacherName: OptionalText,
  replacementTeacherName: OptionalText,
});

// My DU fills every free period of the weekly grid with an item whose fields are all null.
const EmptySlot = Schema.Struct({ uid: Schema.Null });

export const ScheduleWeek = Schema.Struct({
  studyYear: Schema.Int,
  term: Schema.Int,
  weekNumber: Schema.Int,
  slots: Schema.Array(
    Schema.Struct({
      weekDay: Schema.Struct({
        id: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 7 })),
      }),
      items: Schema.Array(Schema.Union([Lesson, EmptySlot])),
    }),
  ),
});

export type ScheduleWeek = typeof ScheduleWeek.Type;

/** How many weeks a term has, as a number or its text. */
export const TermLength = Schema.Struct({
  value: Schema.Union([Schema.Finite, Schema.FiniteFromString]).check(
    Schema.isInt(),
    Schema.isBetween({ minimum: 1, maximum: 30 }),
  ),
});
