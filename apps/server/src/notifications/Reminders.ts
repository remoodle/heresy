import type { Notification } from "@heresy/contracts/bot-rpcs";
import { durationToMs } from "@heresy/shared/dates";
import { getAlmatyDateParts, normalizeDigestWeekdays } from "@heresy/shared/schedule/digest";
import { applyScheduleFilters, normalizeScheduleFilters } from "@heresy/shared/schedule/filters";
import { mergeAdjacentScheduleItems, toWeeklySchedule } from "@heresy/shared/schedule/week";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as WorkflowEngine from "effect/workflow/WorkflowEngine";
import * as Moodle from "../moodle/Moodle.ts";
import * as CalendarEvents from "../persistence/CalendarEvents.ts";
import type { DatabaseError } from "../persistence/Database.ts";
import * as MyDuConnections from "../persistence/MyDuConnections.ts";
import * as SentNotifications from "../persistence/SentNotifications.ts";
import type { SentNotification } from "../persistence/SentNotifications.ts";
import * as Users from "../persistence/Users.ts";
import type { User } from "../persistence/Users.ts";
import { trackDeadlineReminders } from "./deadline-reminders.ts";
import { DeliverNotification } from "./DeliverNotification.ts";

/** How often the checks run. A digest goes out with the first check at or after its time. */
export const CHECK_MINUTES = 10;

/** Decides who is told what and when. `DeliverNotification` does the telling. */
export class Reminders extends Context.Service<
  Reminders,
  {
    readonly checkDeadlines: Effect.Effect<void, DatabaseError>;
    readonly checkClasses: Effect.Effect<void, DatabaseError>;
    /** `at` is when the check was due, so a late one still sends that time's digests. */
    readonly checkDigests: (at: Date) => Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/notifications/Reminders") {}

const almatyTime = (wallClock: string) => Date.parse(`${wallClock.replace(" ", "T")}+05:00`);

const minutesOfDay = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);

  return hours! * 60 + minutes!;
};

const make = Effect.gen(function* () {
  const users = yield* Users.Users;
  const moodle = yield* Moodle.Moodle;
  const calendarEvents = yield* CalendarEvents.CalendarEvents;
  const connections = yield* MyDuConnections.MyDuConnections;
  const sent = yield* SentNotifications.SentNotifications;
  const workflows = yield* WorkflowEngine.WorkflowEngine;

  // Recorded once the delivery is stored. Should the server stop in between, the next check
  // starts the same delivery again, which the key makes a no-op.
  const deliver = (
    user: User,
    options: {
      readonly key: string;
      readonly expiresAt: number;
      readonly notification: Notification;
      readonly reminders: ReadonlyArray<SentNotification>;
    },
  ) =>
    DeliverNotification.execute(
      {
        key: `${user.id}:${options.key}`,
        userId: user.id,
        chatId: user.telegramId,
        expiresAt: options.expiresAt,
        notification: options.notification,
      },
      { discard: true },
    ).pipe(
      Effect.provideService(WorkflowEngine.WorkflowEngine, workflows),
      Effect.andThen(sent.record(user.id, options.reminders)),
    );

  // One user's failure must not cost the others their reminders.
  const forEachUser = <E>(
    recipients: ReadonlyArray<User>,
    check: (user: User) => Effect.Effect<void, E>,
  ) =>
    Effect.forEach(
      recipients,
      (user) =>
        check(user).pipe(
          Effect.catchCause((cause) => Effect.logError("A reminder check failed", cause)),
          Effect.annotateLogs({ userId: user.id }),
        ),
      { concurrency: 10, discard: true },
    );

  const readClasses = (user: User) =>
    Effect.map(connections.findSchedule(user.id), (schedule) => {
      const filters = normalizeScheduleFilters(user.scheduleFilters);
      const items = applyScheduleFilters(schedule, filters, user.excludedCourses);

      return filters.combineAdjacentPairs ? mergeAdjacentScheduleItems(items) : items;
    });

  const checkUserDeadlines = Effect.fn("Reminders.checkUserDeadlines")(function* (user: User) {
    if (!user.moodleCalendarUrl || user.thresholds.length === 0) {
      return;
    }

    yield* moodle.fetchDeadlines(user.moodleCalendarUrl).pipe(
      Effect.flatMap((events) => calendarEvents.replaceForUser(user.id, events)),
      Effect.catchTag("MoodleFeedError", (error) =>
        Effect.logWarning(`${error.message}. Using the saved events.`),
      ),
    );

    const events = (yield* calendarEvents.listByUserId(user.id)).filter(
      (event) => !user.excludedCourses.includes(event.courseName ?? ""),
    );

    const now = yield* DateTime.nowAsDate;
    const history = yield* sent.listByUserId(user.id);
    const pending = trackDeadlineReminders(user.thresholds, events, now, history);

    if (pending.length === 0) {
      return;
    }

    const due = events.filter((event) => pending.some(({ eventId }) => eventId === event.uid));

    yield* deliver(user, {
      key: `deadlines:${pending
        .map(({ eventId, thresholdAt }) => `${eventId}@${thresholdAt}`)
        .sort()
        .join(",")}`,
      expiresAt: Math.min(...due.map((event) => event.timestampMs)),
      notification: { kind: "deadlines", events: due },
      reminders: pending,
    });
  });

  const checkUserClasses = Effect.fn("Reminders.checkUserClasses")(function* (user: User) {
    const now = yield* DateTime.nowAsDate;
    const windowEnd = now.getTime() + durationToMs(user.scheduleReminderOffset);
    const history = new Set((yield* sent.listByUserId(user.id)).map(({ eventId }) => eventId));

    const upcoming = (yield* readClasses(user))
      .map((item) => ({
        item,
        startsAt: almatyTime(item.start),
        eventId: `sched:${item.id}:${item.start.slice(0, 10)}`,
      }))
      .filter(
        ({ startsAt, eventId }) =>
          startsAt > now.getTime() && startsAt <= windowEnd && !history.has(eventId),
      );

    if (upcoming.length === 0) {
      return;
    }

    const startsAt = Math.min(...upcoming.map((lesson) => lesson.startsAt));

    yield* deliver(user, {
      key: `classes:${upcoming.map(({ eventId }) => eventId).join(",")}`,
      expiresAt: startsAt,
      notification: { kind: "classes", startsAt, items: upcoming.map(({ item }) => item) },
      reminders: upcoming.map(({ eventId }) => ({ eventId, triggeredAt: now })),
    });
  });

  const checkUserDigest = Effect.fn("Reminders.checkUserDigest")(function* (user: User, at: Date) {
    const { dateKey, time, weekday } = getAlmatyDateParts(at);
    const sinceDigest = minutesOfDay(time) - minutesOfDay(user.digestTime);

    if (
      !normalizeDigestWeekdays(user.digestWeekdays).includes(weekday) ||
      sinceDigest < 0 ||
      sinceDigest >= CHECK_MINUTES
    ) {
      return;
    }

    const reminder = { eventId: `digest:${dateKey}`, triggeredAt: at };

    if ((yield* sent.listByUserId(user.id)).some(({ eventId }) => eventId === reminder.eventId)) {
      return;
    }

    const today = (yield* readClasses(user)).filter((item) => item.start.startsWith(dateKey));

    if (today.length === 0) {
      yield* sent.record(user.id, [reminder]);

      return;
    }

    yield* deliver(user, {
      key: reminder.eventId,
      // A digest of today's classes makes no sense tomorrow.
      expiresAt: almatyTime(`${dateKey} 23:59`),
      notification: { kind: "digest", items: toWeeklySchedule(today, at) },
      reminders: [reminder],
    });
  });

  return Reminders.of({
    checkDeadlines: Effect.flatMap(users.listDeadlineRecipients, (recipients) =>
      forEachUser(recipients, checkUserDeadlines),
    ),

    checkClasses: Effect.flatMap(users.listClassRecipients, (recipients) =>
      forEachUser(recipients, checkUserClasses),
    ),

    checkDigests: (at) =>
      Effect.flatMap(users.listDigestRecipients, (recipients) =>
        forEachUser(recipients, (user) => checkUserDigest(user, at)),
      ),
  });
});

export const layer = Layer.effect(Reminders, make);
