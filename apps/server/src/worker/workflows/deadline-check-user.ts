import { database } from "../../db";
import { trackDeadlineReminders } from "../../library/deadline-reminders";
import { hatchet } from "../hatchet-client";
import { deadlineNotifyUser } from "./deadline-notify-user";

type Input = {
  userId: number;
  telegramId: number;
  thresholds: Array<string>;
};

export const deadlineCheckUser = hatchet.task<Input>({
  name: "deadline-check-user",
  executionTimeout: "2m",
  fn: async (input, ctx) => {
    if (input.thresholds.length === 0) {
      return;
    }

    const userRow = await database.users.findById(input.userId);

    if (!userRow?.deadlinesEnabled) {
      return;
    }

    let events = await database.calendarEvents.listByUserId(input.userId);

    // Filter out excluded courses
    const excluded = userRow.excludedCourses;

    if (excluded.length > 0) {
      events = events.filter((e) => !excluded.includes(e.courseName ?? ""));
    }

    if (events.length === 0) {
      await ctx.logger.info("no cached calendar events found", { userId: input.userId });

      return;
    }

    const existing = await database.sentNotifications.listByUserId(input.userId);
    const pending = trackDeadlineReminders(input.thresholds, events, existing);

    if (pending.length === 0) {
      return;
    }

    const remindedIds = new Set(pending.map((reminder) => reminder.eventId));

    await ctx.logger.info("queueing reminder delivery", {
      userId: input.userId,
      telegramId: input.telegramId,
      reminderCount: pending.length,
    });

    await deadlineNotifyUser.runNoWait({
      chatId: input.telegramId,
      userId: input.userId,
      events: events.filter((event) => remindedIds.has(event.uid)),
      reminders: pending.map((reminder) => ({
        eventId: reminder.eventId,
        triggeredAt: reminder.triggeredAt.getTime(),
      })),
    });
  },
});
