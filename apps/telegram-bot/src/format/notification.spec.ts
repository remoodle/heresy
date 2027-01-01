import { describe, expect, test } from "vite-plus/test";
import { renderNotification } from "./notification.ts";

const lecture = {
  id: "1",
  start: "2026-04-08 10:00",
  end: "2026-04-08 10:50",
  courseName: "Computer Networks",
  location: "C1.2.240",
  isOnline: false,
  teacher: "A. Teacher",
  type: "lecture" as const,
  lessonType: "Lecture",
};

describe("renderNotification", () => {
  test("class reminders get a map button per room before the close button", () => {
    const online = { ...lecture, id: "2", location: "Teams", isOnline: true };

    const { text, keyboard } = renderNotification(
      {
        kind: "classes",
        startsAt: Date.parse("2026-04-08T10:00:00+05:00"),
        items: [lecture, online],
      },
      new Date("2026-04-08T09:45:00+05:00"),
    );

    expect(text).toContain("15 min");
    expect(text).toContain("Computer Networks");
    expect(keyboard.inline_keyboard.map((row) => row.map((button) => button.text))).toStrictEqual([
      ["Map: C1.2.240"],
      ["Close"],
    ]);
  });
});
