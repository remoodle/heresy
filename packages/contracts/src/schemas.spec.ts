import * as Schema from "effect/Schema";
import { describe, expect, test } from "vite-plus/test";
import { AccountSettings } from "./account.ts";
import { MyDuPeriod } from "./my-du.ts";

describe("MyDuPeriod", () => {
  const accepts = Schema.is(MyDuPeriod);

  test("takes a real Monday of a known term", () => {
    expect(accepts({ term: -1, firstWeekStart: "2026-09-07" })).toBe(true);
    expect(accepts({ term: 1, firstWeekStart: "2026-09-08" })).toBe(false);
    expect(accepts({ term: 1, firstWeekStart: "2026-02-30" })).toBe(false);
    expect(accepts({ term: 4, firstWeekStart: "2026-09-07" })).toBe(false);
  });
});

describe("AccountSettings", () => {
  const accepts = Schema.is(AccountSettings);

  test("bounds how early class reminders come", () => {
    expect(accepts({ scheduleReminderOffset: "PT4H" })).toBe(true);
    expect(accepts({ scheduleReminderOffset: "PT4H1M" })).toBe(false);
    expect(accepts({ scheduleReminderOffset: "PT30S" })).toBe(false);
    expect(accepts({ scheduleReminderOffset: "soon" })).toBe(false);
  });
});
