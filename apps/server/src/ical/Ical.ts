import { SubscriptionNotFound } from "@heresy/contracts/schedule";
import type { CalendarFilter, IcalSubscription } from "@heresy/contracts/schedule";
import {
  generateCalendarEventsIcal,
  mergeAdjacentCalendarEvents,
  scheduleToCalendarEvents,
} from "@heresy/shared/ical";
import { filterSchedule } from "@heresy/shared/schedule/items";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ServerConfig from "../config.ts";
import { randomToken } from "../crypto.ts";
import type { DatabaseError } from "../persistence/Database.ts";
import * as IcalTokens from "../persistence/IcalTokens.ts";
import * as MyDuConnections from "../persistence/MyDuConnections.ts";

/** Class calendars that calendar apps subscribe to. The unguessable token is the only credential. */
export class Ical extends Context.Service<
  Ical,
  {
    readonly getSubscription: (
      userId: number,
    ) => Effect.Effect<IcalSubscription | null, DatabaseError>;
    /** Issues a new URL; any previous URL stops working. */
    readonly createSubscription: (
      userId: number,
      filters: CalendarFilter,
    ) => Effect.Effect<IcalSubscription, DatabaseError>;
    readonly updateSubscription: (
      userId: number,
      filters: CalendarFilter,
    ) => Effect.Effect<void, SubscriptionNotFound | DatabaseError>;
    /** The feed as iCalendar text. */
    readonly readFeed: (
      token: string,
    ) => Effect.Effect<string, SubscriptionNotFound | DatabaseError>;
  }
>()("@heresy/server/ical/Ical") {}

const make = Effect.gen(function* () {
  const { publicUrl } = yield* ServerConfig.ServerConfig;
  const tokens = yield* IcalTokens.IcalTokens;
  const connections = yield* MyDuConnections.MyDuConnections;

  const subscription = (token: string, filters: CalendarFilter) => ({
    url: `${publicUrl}/api/ical/${token}`,
    filters,
  });

  return Ical.of({
    getSubscription: Effect.fn("Ical.getSubscription")(function* (userId) {
      const row = yield* tokens.findByUserId(userId);

      return row ? subscription(row.token, row.filters) : null;
    }),

    createSubscription: Effect.fn("Ical.createSubscription")(function* (userId, filters) {
      const token = randomToken();

      yield* tokens.upsert({ userId, token, filters });

      return subscription(token, filters);
    }),

    updateSubscription: Effect.fn("Ical.updateSubscription")(function* (userId, filters) {
      if (!(yield* tokens.updateFilters(userId, filters))) {
        return yield* new SubscriptionNotFound({});
      }
    }),

    readFeed: Effect.fn("Ical.readFeed")(function* (token) {
      const row = yield* tokens.findByToken(token);

      if (!row) {
        return yield* new SubscriptionNotFound({});
      }

      const { filters, userId } = row;

      const events = scheduleToCalendarEvents(
        filterSchedule(yield* connections.findSchedule(userId), filters),
      );

      return generateCalendarEventsIcal(
        filters.ical?.combineAdjacentPairs ? mergeAdjacentCalendarEvents(events) : events,
        filters.ical?.startDate,
        filters.ical?.endDate,
      );
    }),
  });
});

export const layer = Layer.effect(Ical, make);
