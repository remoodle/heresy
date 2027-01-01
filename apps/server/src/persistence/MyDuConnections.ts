import type { MyDuPeriod } from "@heresy/contracts/my-du";
import type { ScheduleItem } from "@heresy/contracts/schedule";
import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Database, failed } from "./Database.ts";
import type { DatabaseError } from "./Database.ts";
import { myDuConnections, myDuLoginRequests } from "./schema.ts";

export type MyDuConnection = typeof myDuConnections.$inferSelect;

export type MyDuSettings = MyDuPeriod & { readonly studyYear: number };

/**
 * A sync's claim on a connection: My DU rotates refresh tokens, so two concurrent syncs would
 * revoke each other. Writes made under a lease only land while it is still held.
 */
export type SyncLease = { readonly userId: number; readonly until: number };

export class MyDuConnections extends Context.Service<
  MyDuConnections,
  {
    readonly find: (userId: number) => Effect.Effect<MyDuConnection | undefined, DatabaseError>;
    readonly findSchedule: (
      userId: number,
    ) => Effect.Effect<ReadonlyArray<ScheduleItem>, DatabaseError>;
    readonly listSyncDue: (
      attemptedBefore: Date,
    ) => Effect.Effect<ReadonlyArray<number>, DatabaseError>;
    /** Replaces the connection and forgets its classes, for they may be another student's. */
    readonly replace: (
      userId: number,
      credentials: string,
      settings: MyDuSettings,
    ) => Effect.Effect<void, DatabaseError>;
    /** Forgets the classes of the previous period and any sync still fetching them. */
    readonly updateSettings: (
      userId: number,
      settings: MyDuSettings,
    ) => Effect.Effect<void, DatabaseError>;
    /** Saved classes stay; only the ability to refresh them is removed. */
    readonly disconnect: (userId: number) => Effect.Effect<void, DatabaseError>;

    readonly saveLoginRequest: (
      userId: number,
      state: string,
      expiresAt: Date,
    ) => Effect.Effect<void, DatabaseError>;
    readonly findLoginRequest: (
      userId: number,
    ) => Effect.Effect<typeof myDuLoginRequests.$inferSelect | undefined, DatabaseError>;
    /** True for the one caller who gets to use the request. */
    readonly consumeLoginRequest: (
      userId: number,
      state: string,
    ) => Effect.Effect<boolean, DatabaseError>;

    /** The connection, or `undefined` when there is none or another sync holds it. */
    readonly acquireLease: (
      lease: SyncLease,
    ) => Effect.Effect<MyDuConnection | undefined, DatabaseError>;
    readonly updateCredentials: (
      lease: SyncLease,
      credentials: string | null,
    ) => Effect.Effect<void, DatabaseError>;
    readonly saveSchedule: (
      lease: SyncLease,
      events: ReadonlyArray<ScheduleItem>,
    ) => Effect.Effect<void, DatabaseError>;
    readonly saveSyncError: (
      lease: SyncLease,
      syncError: string,
    ) => Effect.Effect<void, DatabaseError>;
    readonly releaseLease: (lease: SyncLease) => Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/persistence/MyDuConnections") {}

const held = (lease: SyncLease) =>
  and(eq(myDuConnections.userId, lease.userId), eq(myDuConnections.lockedUntil, lease.until));

const make = Effect.gen(function* () {
  const db = yield* Database;

  const updateHeld = (
    lease: SyncLease,
    set: Partial<typeof myDuConnections.$inferInsert>,
    operation: string,
  ) =>
    db.update(myDuConnections).set(set).where(held(lease)).pipe(failed(operation), Effect.asVoid);

  return MyDuConnections.of({
    find: Effect.fn("MyDuConnections.find")(function* (userId) {
      const [row] = yield* db
        .select()
        .from(myDuConnections)
        .where(eq(myDuConnections.userId, userId))
        .pipe(failed("find a My DU connection"));

      return row;
    }),

    findSchedule: Effect.fn("MyDuConnections.findSchedule")(function* (userId) {
      const [row] = yield* db
        .select({ events: myDuConnections.events })
        .from(myDuConnections)
        .where(eq(myDuConnections.userId, userId))
        .pipe(failed("find a schedule"));

      return row?.events ?? [];
    }),

    listSyncDue: Effect.fn("MyDuConnections.listSyncDue")(function* (attemptedBefore) {
      const rows = yield* db
        .select({ userId: myDuConnections.userId })
        .from(myDuConnections)
        .where(
          and(
            isNotNull(myDuConnections.credentials),
            or(
              isNull(myDuConnections.lastAttemptAt),
              lt(myDuConnections.lastAttemptAt, attemptedBefore),
            ),
          ),
        )
        .pipe(failed("list My DU connections to sync"));

      return rows.map((row) => row.userId);
    }),

    replace: Effect.fn("MyDuConnections.replace")(function* (userId, credentials, settings) {
      yield* db
        .insert(myDuConnections)
        .values({ userId, credentials, ...settings })
        .onConflictDoUpdate({
          target: myDuConnections.userId,
          set: {
            credentials,
            ...settings,
            events: [],
            lastSyncedAt: null,
            lastAttemptAt: null,
            syncError: null,
            lockedUntil: 0,
          },
        })
        .pipe(failed("save a My DU connection"));
    }),

    updateSettings: Effect.fn("MyDuConnections.updateSettings")(function* (userId, settings) {
      yield* db
        .update(myDuConnections)
        .set({ ...settings, events: [], lastSyncedAt: null, syncError: null, lockedUntil: 0 })
        .where(eq(myDuConnections.userId, userId))
        .pipe(failed("update a My DU connection"));
    }),

    disconnect: Effect.fn("MyDuConnections.disconnect")(function* (userId) {
      yield* db
        .update(myDuConnections)
        .set({ credentials: null, syncError: null, lockedUntil: 0 })
        .where(eq(myDuConnections.userId, userId));
      yield* db.delete(myDuLoginRequests).where(eq(myDuLoginRequests.userId, userId));
    }, failed("disconnect My DU")),

    saveLoginRequest: Effect.fn("MyDuConnections.saveLoginRequest")(
      function* (userId, state, expiresAt) {
        yield* db
          .insert(myDuLoginRequests)
          .values({ userId, state, expiresAt })
          .onConflictDoUpdate({ target: myDuLoginRequests.userId, set: { state, expiresAt } })
          .pipe(failed("save a My DU login request"));
      },
    ),

    findLoginRequest: Effect.fn("MyDuConnections.findLoginRequest")(function* (userId) {
      const [row] = yield* db
        .select()
        .from(myDuLoginRequests)
        .where(eq(myDuLoginRequests.userId, userId))
        .pipe(failed("find a My DU login request"));

      return row;
    }),

    consumeLoginRequest: Effect.fn("MyDuConnections.consumeLoginRequest")(
      function* (userId, state) {
        const deleted = yield* db
          .delete(myDuLoginRequests)
          .where(and(eq(myDuLoginRequests.userId, userId), eq(myDuLoginRequests.state, state)))
          .returning({ userId: myDuLoginRequests.userId })
          .pipe(failed("consume a My DU login request"));

        return deleted.length === 1;
      },
    ),

    acquireLease: Effect.fn("MyDuConnections.acquireLease")(function* (lease) {
      const now = yield* DateTime.nowAsDate;

      const [row] = yield* db
        .update(myDuConnections)
        .set({ lockedUntil: lease.until, lastAttemptAt: now })
        .where(
          and(
            eq(myDuConnections.userId, lease.userId),
            lt(myDuConnections.lockedUntil, now.getTime()),
          ),
        )
        .returning()
        .pipe(failed("lease a My DU connection"));

      return row;
    }),

    updateCredentials: (lease, credentials) =>
      updateHeld(lease, { credentials }, "update My DU credentials"),

    saveSchedule: Effect.fn("MyDuConnections.saveSchedule")(function* (lease, events) {
      const lastSyncedAt = yield* DateTime.nowAsDate;

      yield* updateHeld(lease, { events, lastSyncedAt, syncError: null }, "save a schedule");
    }),

    saveSyncError: (lease, syncError) => updateHeld(lease, { syncError }, "save a sync error"),

    releaseLease: (lease) => updateHeld(lease, { lockedUntil: 0 }, "release a My DU connection"),
  });
});

export const layer = Layer.effect(MyDuConnections, make);
