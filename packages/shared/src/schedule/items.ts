import type { CalendarFilter, CourseFilter, ScheduleItem } from "@heresy/contracts/schedule";

export function defaultCourseFilter(): CourseFilter {
  return { enabled: true, lecture: true, practice: true, online: true, offline: true };
}

export function defaultFilters(): CalendarFilter {
  return { classes: true, courses: {} };
}

export function filterSchedule(items: ReadonlyArray<ScheduleItem>, filters: CalendarFilter) {
  if (filters.classes === false) {
    return [];
  }

  return items.filter((item) => {
    const course = filters.courses[item.courseName] ?? defaultCourseFilter();

    return (
      course.enabled &&
      (item.type === null || course[item.type]) &&
      course[item.isOnline ? "online" : "offline"]
    );
  });
}
