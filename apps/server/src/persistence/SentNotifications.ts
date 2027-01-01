import { eq } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Database, failed } from "./Database.ts";
import type { DatabaseError } from "./Database.ts";
import { sentNotifications } from "./schema.ts";

export type SentNotification = { readonly eventId: string; readonly triggeredAt: Date };

/** What each user has been told about, so nobody is told twice. */
export class SentNotifications extends Context.Service<
  SentNotifications,
  {
    readonly listByUserId: (
      userId: number,
    ) => Effect.Effect<ReadonlyArray<SentNotification>, DatabaseError>;
    readonly record: (
      userId: number,
      notifications: ReadonlyArray<SentNotification>,
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/persistence/SentNotifications") {}

const make = Effect.gen(function* () {
  const db = yield* Database;

  return SentNotifications.of({
    listByUserId: (userId) =>
      db
        .select({
          eventId: sentNotifications.eventId,
          triggeredAt: sentNotifications.triggeredAt,
        })
        .from(sentNotifications)
        .where(eq(sentNotifications.userId, userId))
        .pipe(failed("list sent notifications")),

    record: Effect.fn("SentNotifications.record")(function* (userId, notifications) {
      yield* db
        .insert(sentNotifications)
        .values(notifications.map(({ eventId, triggeredAt }) => ({ userId, eventId, triggeredAt })))
        .onConflictDoNothing()
        .pipe(failed("record sent notifications"));
    }),
  });
});

export const layer = Layer.effect(SentNotifications, make);
