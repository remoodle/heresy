import { describe, expect, test } from "vite-plus/test";
import type { DeadlineEvent } from "@heresy/contracts/moodle";
import { trackDeadlineReminders } from "./deadline-reminders.ts";

const now = new Date("2026-04-08T12:00:00Z");

describe("deadline reminders", () => {
  test("tracks reminders once the next threshold is reached", () => {
    const events: Array<DeadlineEvent> = [
      {
        uid: "event-1",
        summary: "Assignment 1 is due",
        timestampMs: Date.parse("2026-04-08T23:00:00Z"),
        courseName: "Research Methods and Tools",
      },
      {
        uid: "event-2",
        summary: "Practice 1 is due",
        timestampMs: Date.parse("2026-04-13T00:00:00Z"),
        courseName: "Computer Networks",
      },
    ];

    const reminders = trackDeadlineReminders(["PT6H", "PT12H", "P1D"], events, now, []);

    expect(reminders).toStrictEqual([
      {
        eventId: "event-1",
        triggeredAt: now,
        // 12 hours before it is due.
        thresholdAt: Date.parse("2026-04-08T11:00:00Z"),
      },
    ]);
  });

  test("does not create reminders before any threshold starts", () => {
    const events: Array<DeadlineEvent> = [
      {
        uid: "event-1",
        summary: "Assignment 1 is due",
        timestampMs: Date.parse("2026-04-09T00:01:00Z"),
        courseName: "Research Methods and Tools",
      },
    ];

    const reminders = trackDeadlineReminders(["PT12H"], events, now, []);

    expect(reminders).toStrictEqual([]);
  });

  test("does not recreate reminders already sent for the active threshold window", () => {
    const events: Array<DeadlineEvent> = [
      {
        uid: "event-1",
        summary: "Assignment 1 is due",
        timestampMs: Date.parse("2026-04-08T23:00:00Z"),
        courseName: "Research Methods and Tools",
      },
    ];

    const reminders = trackDeadlineReminders(["PT12H"], events, now, [
      {
        eventId: "event-1",
        triggeredAt: new Date("2026-04-08T11:30:00Z"),
      },
    ]);

    expect(reminders).toStrictEqual([]);
  });
});
