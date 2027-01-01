import type { Account, AccountSettings, TelegramProfile } from "@heresy/contracts/account";
import { MyDuError } from "@heresy/contracts/my-du";
import { normalizeDigestWeekdays } from "@heresy/shared/schedule/digest";
import { normalizeScheduleFilters } from "@heresy/shared/schedule/filters";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type { DatabaseError } from "../persistence/Database.ts";
import * as Users from "../persistence/Users.ts";
import type { UserWithSchedule } from "../persistence/Users.ts";

export class Accounts extends Context.Service<
  Accounts,
  {
    readonly get: (userId: number) => Effect.Effect<Account, DatabaseError>;
    /** Creates the account, or refreshes the name and username of the existing one. */
    readonly register: (profile: TelegramProfile) => Effect.Effect<Account, DatabaseError>;
    readonly update: (
      userId: number,
      settings: AccountSettings,
    ) => Effect.Effect<Account, MyDuError | DatabaseError>;
    readonly remove: (userId: number) => Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/accounts/Accounts") {}

const toAccount = (user: UserWithSchedule): Account => ({
  id: user.id,
  telegramId: user.telegramId,
  name: user.name,
  username: user.username,
  moodleConnected: user.moodleCalendarUrl !== null,
  hasSchedule: user.hasSchedule,
  deadlinesEnabled: user.deadlinesEnabled,
  thresholds: user.thresholds,
  scheduleEnabled: user.scheduleEnabled,
  scheduleReminderOffset: user.scheduleReminderOffset,
  digestEnabled: user.digestEnabled,
  digestTime: user.digestTime,
  digestWeekdays: normalizeDigestWeekdays(user.digestWeekdays),
  excludedCourses: user.excludedCourses,
  scheduleFilters: normalizeScheduleFilters(user.scheduleFilters),
});

const make = Effect.gen(function* () {
  const users = yield* Users.Users;

  const get = Effect.fn("Accounts.get")(function* (userId: number) {
    const user = yield* users.findById(userId);

    // Callers hold the id of a user they just looked up.
    return user ? toAccount(user) : yield* Effect.die(`User ${userId} is gone`);
  });

  return Accounts.of({
    get,

    register: Effect.fn("Accounts.register")(function* (profile) {
      const { id } = yield* users.upsertByTelegramId(profile.id, {
        name: [profile.first_name, profile.last_name].filter(Boolean).join(" "),
        username: profile.username ?? null,
      });

      return yield* get(id);
    }),

    update: Effect.fn("Accounts.update")(function* (userId, settings) {
      const { hasSchedule } = yield* get(userId);

      // Class reminders and the digest are built from the My DU schedule.
      if (!hasSchedule && (settings.scheduleEnabled || settings.digestEnabled)) {
        return yield* new MyDuError({ reason: "notConnected" });
      }

      yield* users.update(userId, settings);

      return yield* get(userId);
    }),

    remove: users.remove,
  });
});

export const layer = Layer.effect(Accounts, make);
