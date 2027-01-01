import { InlineKeyboard } from "grammy";
import { AITUMAP_URL } from "../links.ts";
import { m } from "../i18n/messages.js";
import {
  aboutCallback,
  menuCallback,
  settingsCallback,
  deadlinesCallback,
  scheduleCallback,
} from "../callback-data.ts";

export function buildMenuKeyboard(calendarUrl: string) {
  return new InlineKeyboard()
    .text(m.menu_button_deadlines(), deadlinesCallback.pack({}))
    .text(m.menu_button_schedule(), scheduleCallback.pack({}))
    .row()
    .text(m.ui_settings(), settingsCallback.pack({}))
    .text(m.ui_about(), aboutCallback.pack({}))
    .row()
    .webApp(m.ui_map(), AITUMAP_URL)
    .url(m.ui_calendar(), calendarUrl);
}

export function buildBackToMenuKeyboard() {
  return new InlineKeyboard().text(m.ui_back(), menuCallback.pack({}));
}
