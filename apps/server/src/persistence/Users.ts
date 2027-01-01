import { DEFAULT_THRESHOLDS } from "@heresy/shared/reminders";
import { and, eq, getColumns, isNotNull, sql } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Database, failed } from "./Database.ts";
import type { DatabaseError } from "./Database.ts";
import { myDuConnections, users } from "./schema.ts";

export type User = typeof users.$inferSelect;

export type UserWithSchedule = User & { readonly hasSchedule: boolean };

export type UserPatch = Partial<Omit<typeof users.$inferInsert, "id" | "telegramId" | "createdAt">>;

export class Users extends Context.Service<
  Users,
  {
    readonly findById: (id: number) => Effect.Effect<UserWithSchedule | undefined, DatabaseError>;
    readonly findByTelegramId: (
      telegramId: number,
    ) => Effect.Effect<User | undefined, DatabaseError>;
    readonly upsertByTelegramId: (
      telegramId: number,
      profile: Pick<User, "name" | "username">,
    ) => Effect.Effect<User, DatabaseError>;
    readonly update: (id: number, patch: UserPatch) => Effect.Effect<void, DatabaseError>;
    /** Sessions, connections, cached events, and reminder history go with the user. */
    readonly remove: (id: number) => Effect.Effect<void, DatabaseError>;
    readonly listDeadlineRecipients: Effect.Effect<ReadonlyArray<User>, DatabaseError>;
    readonly listClassRecipients: Effect.Effect<ReadonlyArray<User>, DatabaseError>;
    readonly listDigestRecipients: Effect.Effect<ReadonlyArray<User>, DatabaseError>;
  }
>()("@heresy/server/persistence/Users") {}

const make = Effect.gen(function* () {
  const db = yield* Database;

  const listScheduleRecipients = (setting: "scheduleEnabled" | "digestEnabled") =>
    db
      .select(getColumns(users))
      .from(users)
      .innerJoin(myDuConnections, eq(myDuConnections.userId, users.id))
      .where(eq(users[setting], true))
      .pipe(failed("list schedule recipients"));

  return Users.of({
    findById: Effect.fn("Users.findById")(function* (id) {
      const [user] = yield* db
        .select({
          ...getColumns(users),
          // True once My DU has been connected, even if updates are paused, because saved classes
          // stay usable.
          hasSchedule: sql<boolean>`${myDuConnections.userId} is not null`.mapWith(Boolean),
        })
        .from(users)
        .leftJoin(myDuConnections, eq(myDuConnections.userId, users.id))
        .where(eq(users.id, id))
        .pipe(failed("find a user"));

      return user;
    }),

    findByTelegramId: Effect.fn("Users.findByTelegramId")(function* (telegramId) {
      const [user] = yield* db
        .select()
        .from(users)
        .where(eq(users.telegramId, telegramId))
        .pipe(failed("find a Telegram user"));

      return user;
    }),

    upsertByTelegramId: Effect.fn("Users.upsertByTelegramId")(function* (telegramId, profile) {
      const [user] = yield* db
        .insert(users)
        .values({ telegramId, thresholds: DEFAULT_THRESHOLDS, ...profile })
        .onConflictDoUpdate({ target: users.telegramId, set: profile })
        .returning()
        .pipe(failed("save a user"));

      return user!;
    }),

    update: Effect.fn("Users.update")(function* (id, patch) {
      // Drizzle rejects an update that sets nothing.
      if (Object.keys(patch).length > 0) {
        yield* db.update(users).set(patch).where(eq(users.id, id)).pipe(failed("update a user"));
      }
    }),

    remove: Effect.fn("Users.remove")(function* (id) {
      yield* db.delete(users).where(eq(users.id, id)).pipe(failed("delete a user"));
    }),

    listDeadlineRecipients: db
      .select()
      .from(users)
      .where(and(eq(users.deadlinesEnabled, true), isNotNull(users.moodleCalendarUrl)))
      .pipe(failed("list deadline recipients")),

    listClassRecipients: listScheduleRecipients("scheduleEnabled"),

    listDigestRecipients: listScheduleRecipients("digestEnabled"),
  });
});

export const layer = Layer.effect(Users, make);
