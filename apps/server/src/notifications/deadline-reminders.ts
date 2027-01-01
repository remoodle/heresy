import type { DeadlineEvent } from "@heresy/contracts/moodle";
import { durationToMs } from "@heresy/shared/dates";
import type { SentNotification } from "../persistence/SentNotifications.ts";

export type PendingReminder = SentNotification & {
  /** When the reminder became due, which tells it from the event's earlier and later ones. */
  readonly thresholdAt: number;
};

/** One reminder per event whose closest reached threshold has not been sent yet. */
export function trackDeadlineReminders(
  thresholds: ReadonlyArray<string>,
  events: ReadonlyArray<DeadlineEvent>,
  now: Date,
  sent: ReadonlyArray<SentNotification>,
): Array<PendingReminder> {
  const thresholdsMs = thresholds.map(durationToMs).sort((a, b) => a - b);

  return events.flatMap((event) => {
    const remainingMs = event.timestampMs - now.getTime();
    const threshold = thresholdsMs.find((thresholdMs) => thresholdMs >= remainingMs);

    if (!(remainingMs > 0) || threshold === undefined) {
      return [];
    }

    const thresholdAt = event.timestampMs - threshold;

    const alreadySent = sent.some(
      (reminder) => reminder.eventId === event.uid && reminder.triggeredAt.getTime() >= thresholdAt,
    );

    return alreadySent ? [] : [{ eventId: event.uid, triggeredAt: now, thresholdAt }];
  });
}
