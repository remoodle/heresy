import { Temporal } from "temporal-polyfill";

// Accepts 2026-09-07 or 07.09.2026. Teaching week 1 always starts on a Monday.
export function parseFirstWeekStart(input: string) {
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(input.trim());

  try {
    const date = dotted
      ? Temporal.PlainDate.from(
          { year: Number(dotted[3]), month: Number(dotted[2]), day: Number(dotted[1]) },
          { overflow: "reject" },
        )
      : Temporal.PlainDate.from(input.trim(), { overflow: "reject" });

    return date.dayOfWeek === 1 ? date.toString() : null;
  } catch {
    return null;
  }
}

// My DU names academic years after the calendar year they start in. Every period of a
// year starts between late August and the following summer, so August is the boundary.
export function studyYearOf(firstWeekStart: string) {
  const date = Temporal.PlainDate.from(firstWeekStart);

  return date.month >= 8 ? date.year : date.year - 1;
}
