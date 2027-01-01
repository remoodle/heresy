import { and, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Database, failed } from "./Database.ts";
import type { DatabaseError } from "./Database.ts";
import { loginRequests, sessions, users } from "./schema.ts";
import type { User } from "./Users.ts";

/** Web sessions and the sign-in requests that lead to them. Tokens and secrets arrive hashed. */
export class Sessions extends Context.Service<
  Sessions,
  {
    readonly create: (
      tokenHash: string,
      userId: number,
      expiresAt: Date,
    ) => Effect.Effect<void, DatabaseError>;
    readonly findUser: (tokenHash: string) => Effect.Effect<User | undefined, DatabaseError>;
    readonly remove: (tokenHash: string) => Effect.Effect<void, DatabaseError>;
    /** Also clears what has expired. */
    readonly createLoginRequest: (
      code: string,
      pollSecretHash: string,
      expiresAt: Date,
    ) => Effect.Effect<void, DatabaseError>;
    /** One-shot: an already approved code cannot be re-pointed at another account. */
    readonly approveLoginRequest: (
      code: string,
      userId: number,
    ) => Effect.Effect<boolean, DatabaseError>;
    readonly findLoginRequest: (
      pollSecretHash: string,
    ) => Effect.Effect<typeof loginRequests.$inferSelect | undefined, DatabaseError>;
    /** The user who approved the request, for the one caller who gets to use it. */
    readonly consumeLoginRequest: (
      code: string,
    ) => Effect.Effect<number | undefined, DatabaseError>;
  }
>()("@heresy/server/persistence/Sessions") {}

const make = Effect.gen(function* () {
  const db = yield* Database;

  return Sessions.of({
    create: Effect.fn("Sessions.create")(function* (tokenHash, userId, expiresAt) {
      yield* db
        .insert(sessions)
        .values({ tokenHash, userId, expiresAt })
        .pipe(failed("create a session"));
    }),

    findUser: Effect.fn("Sessions.findUser")(function* (tokenHash) {
      const now = yield* DateTime.nowAsDate;

      const [row] = yield* db
        .select({ user: users })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
        .pipe(failed("find a session"));

      return row?.user;
    }),

    remove: Effect.fn("Sessions.remove")(function* (tokenHash) {
      yield* db
        .delete(sessions)
        .where(eq(sessions.tokenHash, tokenHash))
        .pipe(failed("delete a session"));
    }),

    createLoginRequest: Effect.fn("Sessions.createLoginRequest")(function* (
      code,
      pollSecretHash,
      expiresAt,
    ) {
      const now = yield* DateTime.nowAsDate;

      yield* db.delete(loginRequests).where(lt(loginRequests.expiresAt, now));
      yield* db.delete(sessions).where(lt(sessions.expiresAt, now));
      yield* db.insert(loginRequests).values({ code, pollSecretHash, expiresAt });
    }, failed("create a sign-in request")),

    approveLoginRequest: Effect.fn("Sessions.approveLoginRequest")(function* (code, userId) {
      const now = yield* DateTime.nowAsDate;

      const approved = yield* db
        .update(loginRequests)
        .set({ userId })
        .where(
          and(
            eq(loginRequests.code, code),
            gt(loginRequests.expiresAt, now),
            isNull(loginRequests.userId),
          ),
        )
        .returning({ code: loginRequests.code })
        .pipe(failed("approve a sign-in request"));

      return approved.length === 1;
    }),

    findLoginRequest: Effect.fn("Sessions.findLoginRequest")(function* (pollSecretHash) {
      const now = yield* DateTime.nowAsDate;

      const [row] = yield* db
        .select()
        .from(loginRequests)
        .where(
          and(eq(loginRequests.pollSecretHash, pollSecretHash), gt(loginRequests.expiresAt, now)),
        )
        .pipe(failed("find a sign-in request"));

      return row;
    }),

    consumeLoginRequest: Effect.fn("Sessions.consumeLoginRequest")(function* (code) {
      const [row] = yield* db
        .delete(loginRequests)
        .where(and(eq(loginRequests.code, code), isNotNull(loginRequests.userId)))
        .returning({ userId: loginRequests.userId })
        .pipe(failed("consume a sign-in request"));

      return row?.userId ?? undefined;
    }),
  });
});

export const layer = Layer.effect(Sessions, make);
