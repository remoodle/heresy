import { InlineKeyboard } from "grammy";
import type { Notification } from "@heresy/contracts/bot-rpcs";
import { clearMessageCallback, roomPhotoCallback } from "../callback-data.ts";
import { m } from "../i18n/messages.js";
import { getUniqueRooms } from "../rooms.ts";
import { buildReminderMessage } from "./deadlines.ts";
import { buildClassReminderMessage, buildTodayScheduleMessage } from "./schedule.ts";

// Notifications stay in the chat, so each one carries a button to clear it.
export function renderNotification(notification: Notification, now: Date) {
  switch (notification.kind) {
    case "deadlines":
      return {
        text: buildReminderMessage(notification.events),
        keyboard: new InlineKeyboard().text(m.ui_clear(), clearMessageCallback),
      };
    case "digest":
      return {
        text: buildTodayScheduleMessage(notification.items, now),
        keyboard: new InlineKeyboard().text(m.ui_close(), clearMessageCallback),
      };
    case "classes": {
      const keyboard = new InlineKeyboard();
      const rooms = getUniqueRooms(notification.items);

      for (let i = 0; i < rooms.length; i += 2) {
        for (const room of rooms.slice(i, i + 2)) {
          keyboard.text(m.ui_room_map({ room }), roomPhotoCallback.pack({ room }));
        }

        keyboard.row();
      }

      return {
        text: buildClassReminderMessage(
          notification.items,
          Math.max(0, Math.round((notification.startsAt - now.getTime()) / 60_000)),
        ),
        keyboard: keyboard.text(m.ui_close(), clearMessageCallback),
      };
    }
  }
}
