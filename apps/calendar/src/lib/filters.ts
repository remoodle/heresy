import { CalendarFilter } from "@heresy/contracts/schedule";
import { defaultMoodleFilters } from "@heresy/shared/moodle/events";
import { defaultFilters } from "@heresy/shared/schedule/items";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const FILTERS_STORAGE_KEY = "remoodle-filters";

// What the browser remembers: the subscription's filters plus which Moodle kinds to show.
const StoredFilters = Schema.Struct({
  ...CalendarFilter.fields,
  moodle: Schema.Struct({
    attendance: Schema.Boolean,
    assignment: Schema.Boolean,
    other: Schema.Boolean,
  }),
});

export type StoredFilters = typeof StoredFilters.Type;

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(StoredFilters));

/** Unknown or outdated stored values fall back to the defaults instead of breaking the page. */
export function parseStoredFilters(raw: string | null): StoredFilters {
  return Option.getOrElse(decode(raw), () => ({
    ...defaultFilters(),
    moodle: defaultMoodleFilters(),
  }));
}
