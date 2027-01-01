import { MoodleCalendarUrl } from "@heresy/contracts/moodle";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import { sessionMiddleware } from "./session-middleware";
import { validate } from "./validate";

// Fetches the user's Moodle export live, so it is never cached between page loads.
export const getMoodleEvents = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.getMoodleCalendar()));

export const connectMoodle = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(validate(Schema.Struct({ url: MoodleCalendarUrl })))
  .handler(({ context, data }) => context.call((server) => server.connectMoodle(data)));

export const disconnectMoodle = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.disconnectMoodle()));
