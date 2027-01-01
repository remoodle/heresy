import type { DeadlineEvent } from "@heresy/contracts/moodle";
import { eq } from "drizzle-orm";
import * as Arr from "effect/Array";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Database, failed } from "./Database.ts";
import type { DatabaseError } from "./Database.ts";
import { calendarEvents } from "./schema.ts";

/** The last Moodle feed of each user, so reminders go on while Moodle is down. */
export class CalendarEvents extends Context.Service<
  CalendarEvents,
  {
    readonly listByUserId: (
      userId: number,
    ) => Effect.Effect<ReadonlyArray<DeadlineEvent>, DatabaseError>;
    readonly replaceForUser: (
      userId: number,
      events: ReadonlyArray<DeadlineEvent>,
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/persistence/CalendarEvents") {}

// SQLite takes at most 32,766 values in one statement.
const INSERT_BATCH = 1000;

const make = Effect.gen(function* () {
  const db = yield* Database;

  return CalendarEvents.of({
    listByUserId: Effect.fn("CalendarEvents.listByUserId")(function* (userId) {
      const rows = yield* db
        .select()
        .from(calendarEvents)
        .where(eq(calendarEvents.userId, userId))
        .pipe(failed("list calendar events"));

      return rows.map((row) => ({
        uid: row.eventId,
        summary: row.summary,
        timestampMs: row.timestampMs,
        courseName: row.categories ?? undefined,
        description: row.description ?? undefined,
      }));
    }),

    replaceForUser: Effect.fn("CalendarEvents.replaceForUser")(function* (userId, events) {
      const fetchedAt = yield* DateTime.nowAsDate;

      const rows = events.map((event) => ({
        userId,
        eventId: event.uid,
        summary: event.summary,
        timestampMs: event.timestampMs,
        categories: event.courseName,
        description: event.description,
        fetchedAt,
      }));

      yield* db
        .transaction((tx) =>
          Effect.gen(function* () {
            yield* tx.delete(calendarEvents).where(eq(calendarEvents.userId, userId));

            for (const batch of Arr.chunksOf(rows, INSERT_BATCH)) {
              yield* tx.insert(calendarEvents).values(batch);
            }
          }),
        )
        .pipe(failed("replace calendar events"));
    }),
  });
});

export const layer = Layer.effect(CalendarEvents, make);
