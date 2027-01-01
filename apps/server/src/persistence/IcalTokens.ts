import type { CalendarFilter } from "@heresy/contracts/schedule";
import { eq } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Database, failed } from "./Database.ts";
import type { DatabaseError } from "./Database.ts";
import { icalTokens } from "./schema.ts";

export type IcalToken = typeof icalTokens.$inferSelect;

export class IcalTokens extends Context.Service<
  IcalTokens,
  {
    readonly findByUserId: (userId: number) => Effect.Effect<IcalToken | undefined, DatabaseError>;
    readonly findByToken: (token: string) => Effect.Effect<IcalToken | undefined, DatabaseError>;
    readonly upsert: (row: IcalToken) => Effect.Effect<void, DatabaseError>;
    /** False when the user has no token. */
    readonly updateFilters: (
      userId: number,
      filters: CalendarFilter,
    ) => Effect.Effect<boolean, DatabaseError>;
  }
>()("@heresy/server/persistence/IcalTokens") {}

const make = Effect.gen(function* () {
  const db = yield* Database;

  return IcalTokens.of({
    findByUserId: Effect.fn("IcalTokens.findByUserId")(function* (userId) {
      const [row] = yield* db
        .select()
        .from(icalTokens)
        .where(eq(icalTokens.userId, userId))
        .pipe(failed("find an iCal token"));

      return row;
    }),

    findByToken: Effect.fn("IcalTokens.findByToken")(function* (token) {
      const [row] = yield* db
        .select()
        .from(icalTokens)
        .where(eq(icalTokens.token, token))
        .pipe(failed("find an iCal token"));

      return row;
    }),

    upsert: Effect.fn("IcalTokens.upsert")(function* ({ userId, token, filters }) {
      yield* db
        .insert(icalTokens)
        .values({ userId, token, filters })
        .onConflictDoUpdate({ target: icalTokens.userId, set: { token, filters } })
        .pipe(failed("save an iCal token"));
    }),

    updateFilters: Effect.fn("IcalTokens.updateFilters")(function* (userId, filters) {
      const updated = yield* db
        .update(icalTokens)
        .set({ filters })
        .where(eq(icalTokens.userId, userId))
        .returning({ userId: icalTokens.userId })
        .pipe(failed("update an iCal token"));

      return updated.length === 1;
    }),
  });
});

export const layer = Layer.effect(IcalTokens, make);
