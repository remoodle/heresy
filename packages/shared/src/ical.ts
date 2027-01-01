import type { ScheduleItem } from "@heresy/contracts/schedule";

// Use Kazakhstan's fixed UTC+5 offset. Some browsers still ship timezone data
// from before the 2024 change and resolve Asia/Almaty as UTC+6.
export const CALENDAR_TIME_ZONE = "Etc/GMT-5";

export type IcalCalendarEvent = {
  id: string | number;
  title: string;
  description: string;
  start: string;
  end?: string;
  location: string;
  allDay?: boolean;
};

export function mergeAdjacentCalendarEvents<
  T extends {
    start?: string;
    end?: string;
    title?: string;
    description?: string;
    location?: string;
    calendarId?: string;
  },
>(events: ReadonlyArray<T>): Array<T> {
  const result: Array<T> = [];

  for (const event of [...events].sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""))) {
    const previous = result.at(-1);

    const gap =
      previous?.end && event.start
        ? (Date.parse(event.start.replace(" ", "T") + "+05:00") -
            Date.parse(previous.end.replace(" ", "T") + "+05:00")) /
          60_000
        : -1;

    if (
      previous &&
      previous.start?.slice(0, 10) === event.start?.slice(0, 10) &&
      previous.title === event.title &&
      previous.description === event.description &&
      previous.location === event.location &&
      previous.calendarId === event.calendarId &&
      gap >= 0 &&
      gap <= 15
    ) {
      previous.end = event.end;
    } else {
      result.push({ ...event });
    }
  }

  return result;
}

function escapeText(value: string) {
  return value
    .replaceAll("\\", String.raw`\\`)
    .replaceAll(/\r?\n/g, String.raw`\n`)
    .replaceAll(";", String.raw`\;`)
    .replaceAll(",", String.raw`\,`);
}

// RFC 5545 folds by UTF-8 octets, not JS string length.
function fold(line: string) {
  const lines: Array<string> = [];
  let part = "";
  let size = 0;

  for (const char of line) {
    const length = new TextEncoder().encode(char).length;

    if (size + length > 75) {
      lines.push(part);
      part = " ";
      size = 1;
    }

    part += char;
    size += length;
  }

  lines.push(part);

  return lines.join("\r\n");
}

export function scheduleToCalendarEvents(
  items: ReadonlyArray<ScheduleItem>,
): Array<IcalCalendarEvent> {
  return items.map((item) => ({
    id: item.id,
    title: item.courseName,
    start: item.start,
    end: item.end,
    location: item.location,
    description: [item.teacher, item.lessonType, item.location].filter(Boolean).join(" | "),
  }));
}

/** Formats an Almaty wall-clock "YYYY-MM-DD HH:mm" as an iCal UTC timestamp. */
function timestamp(value: string) {
  return new Date(value.replace(" ", "T") + "+05:00")
    .toISOString()
    .replaceAll(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export function generateCalendarEventsIcal(
  events: ReadonlyArray<IcalCalendarEvent>,
  rangeStart?: Date | string,
  rangeEnd?: Date | string,
) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ReMoodle//My DU Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:My DU schedule",
    "X-WR-TIMEZONE:Asia/Almaty",
  ];

  const stamp = new Date()
    .toISOString()
    .replaceAll(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  for (const event of events) {
    const date = event.start.slice(0, 10);

    const startDate =
      rangeStart instanceof Date ? rangeStart.toISOString().slice(0, 10) : rangeStart;

    const endDate = rangeEnd instanceof Date ? rangeEnd.toISOString().slice(0, 10) : rangeEnd;

    if (startDate && date < startDate) {
      continue;
    }

    if (endDate && date > endDate) {
      continue;
    }
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeText(String(event.id))}@calendar.remoodle.app`,
      `DTSTAMP:${stamp}`,
      event.allDay
        ? `DTSTART;VALUE=DATE:${event.start.replaceAll("-", "")}`
        : `DTSTART:${timestamp(event.start)}`,
      event.allDay
        ? `DTEND;VALUE=DATE:${(event.end ?? event.start).replaceAll("-", "")}`
        : `DTEND:${timestamp(event.end ?? event.start)}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      `LOCATION:${escapeText(event.location)}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");

  return lines.map(fold).join("\r\n") + "\r\n";
}
