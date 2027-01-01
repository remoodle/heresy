import type { MoodleEvent } from "@heresy/contracts/moodle";

export const moodleKinds = {
  attendance: "Attendance",
  assignment: "Assignments",
  other: "Quizzes and other events",
} as const;

export type MoodleFilters = Record<MoodleEvent["kind"], boolean>;

export const defaultMoodleFilters = (): MoodleFilters => ({
  attendance: false,
  assignment: true,
  other: true,
});

export function filterMoodle(events: ReadonlyArray<MoodleEvent>, filters = defaultMoodleFilters()) {
  return events.filter((event) => filters[event.kind]);
}

export function moodleToIcalEvents(events: ReadonlyArray<MoodleEvent>) {
  return events.map((event) => ({
    id: event.id,
    title: event.title,
    start: event.start,
    end: event.end,
    description: [event.courseName, event.description].filter(Boolean).join("\n\n"),
    location: "",
    allDay: event.allDay,
  }));
}
