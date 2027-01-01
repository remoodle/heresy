import { describe, expect, test } from "vite-plus/test";
import { defaultCourseFilter, defaultFilters, filterSchedule } from "./items.ts";
import type { CalendarFilter, CourseFilter, ScheduleItem } from "@heresy/contracts/schedule";

const lecture: ScheduleItem = {
  id: "lecture",
  start: "2026-09-10 19:00",
  end: "2026-09-10 19:50",
  courseName: "Applied Software Development Project",
  location: "C1.3.255L · Main Campus",
  isOnline: false,
  teacher: "Teacher",
  type: "lecture",
  lessonType: "Lectures",
};

const practice: ScheduleItem = {
  ...lecture,
  id: "practice",
  type: "practice",
  lessonType: "Practical classes",
};

const withCourse = (filter: CourseFilter): CalendarFilter => ({
  ...defaultFilters(),
  courses: { [lecture.courseName]: filter },
});

describe("filterSchedule", () => {
  test("filters lectures independently", () => {
    const filters = withCourse({ ...defaultCourseFilter(), lecture: false });

    expect(filterSchedule([lecture, practice], filters)).toEqual([practice]);
  });

  test("filters practical classes independently", () => {
    const filters = withCourse({ ...defaultCourseFilter(), practice: false });

    expect(filterSchedule([lecture, practice], filters)).toEqual([lecture]);
  });

  test("applies event type and format filters to one course only", () => {
    const otherLecture = { ...lecture, id: "other", courseName: "Fault tolerance" };
    const onlinePractice = { ...practice, id: "online", isOnline: true };
    const filters = withCourse({
      ...defaultCourseFilter(),
      lecture: false,
      online: false,
    });

    expect(filterSchedule([lecture, practice, onlinePractice, otherLecture], filters)).toEqual([
      practice,
      otherLecture,
    ]);
  });

  test("disables a whole course without losing its detailed filters", () => {
    const filters = withCourse({
      ...defaultCourseFilter(),
      enabled: false,
      practice: false,
    });

    expect(filterSchedule([lecture, practice], filters)).toEqual([]);
    expect(filters.courses[lecture.courseName]?.practice).toBe(false);
  });
});
