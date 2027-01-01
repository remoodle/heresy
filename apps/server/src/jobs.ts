import * as Clock from "effect/Clock";
import * as ClusterCron from "effect/cluster/ClusterCron";
import * as ClusterWorkflowEngine from "effect/cluster/ClusterWorkflowEngine";
import * as MessageStorage from "effect/cluster/MessageStorage";
import * as SingleRunner from "effect/cluster/SingleRunner";
import * as Singleton from "effect/cluster/Singleton";
import * as Cron from "effect/Cron";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";
import * as MyDu from "./my-du/MyDu.ts";
import * as DeliverNotification from "./notifications/DeliverNotification.ts";
import * as Reminders from "./notifications/Reminders.ts";

// Background work runs on Effect's cluster with this process as its only runner. The queue lives
// in the same SQLite file as everything else, so there is nothing more to operate.

const everyCheck = Cron.parseUnsafe(`*/${Reminders.CHECK_MINUTES} * * * *`);

// Runs follow one another, so checks missed in a short outage are caught up in order.
const catchUp = { calculateNextRunFromPrevious: true, skipIfOlderThan: "1 hour" } as const;

const layerDeadlines = ClusterCron.make({
  name: "Deadlines",
  cron: everyCheck,
  execute: Effect.flatMap(Reminders.Reminders, ({ checkDeadlines }) => checkDeadlines),
  // The latest feed covers every missed check.
  skipIfOlderThan: Duration.minutes(Reminders.CHECK_MINUTES),
});

const layerSchedule = ClusterCron.make({
  name: "Schedule",
  cron: everyCheck,
  execute: Effect.gen(function* () {
    const reminders = yield* Reminders.Reminders;
    const scheduledAt = yield* ClusterCron.CurrentScheduledTime;

    yield* reminders.checkClasses;
    yield* reminders.checkDigests(DateTime.toDateUtc(scheduledAt));
  }),
  ...catchUp,
});

const layerMyDuSync = ClusterCron.make({
  name: "MyDuSync",
  cron: Cron.parseUnsafe("0 * * * *"),
  execute: Effect.flatMap(MyDu.MyDu, ({ syncDue }) => syncDue),
});

const RETENTION = Duration.days(7);

/** Forgets finished work. Deliveries hold their text, and crons leave a row per run. */
const layerRetention = Singleton.make(
  "Retention",
  Effect.gen(function* () {
    const storage = yield* MessageStorage.MessageStorage;
    const completedBefore = (yield* Clock.currentTimeMillis) - Duration.toMillis(RETENTION);

    yield* Effect.forEach(
      [
        "ClusterCron/Deadlines",
        "ClusterCron/Schedule",
        "ClusterCron/MyDuSync",
        `Workflow/${DeliverNotification.DeliverNotification._tag}`,
        "Workflow/-/DurableClock",
      ],
      (entityType) =>
        storage
          .deleteProcessed({ entityType, completedBefore, limit: 1000 })
          .pipe(Effect.repeat({ while: (deleted) => deleted >= 1000 })),
      { discard: true },
    );
  }).pipe(
    Effect.catchCause((cause) => Effect.logWarning("Could not delete finished jobs", cause)),
    Effect.repeat(Schedule.spaced("1 hour")),
  ),
);

/** The durable queue, which also runs `DeliverNotification`. */
export const layerWorkflowEngine = ClusterWorkflowEngine.layer.pipe(
  Layer.provideMerge(
    SingleRunner.layer({
      // No other runner ever joins, so there is nobody to tell about this one.
      runnerStorage: "memory",
    }),
  ),
);

export const layer = Layer.mergeAll(
  layerDeadlines,
  layerSchedule,
  layerMyDuSync,
  layerRetention,
  DeliverNotification.layer,
);
