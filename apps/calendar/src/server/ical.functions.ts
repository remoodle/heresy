import { CalendarFilter } from "@heresy/contracts/schedule";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import { sessionMiddleware } from "./session-middleware";
import { validate } from "./validate";

const filtersInput = validate(Schema.Struct({ filters: CalendarFilter }));

/** The subscription URL and the filters it was saved with, or `null` before one exists. */
export const getIcalSubscription = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.getIcalSubscription()));

/** Issues a new URL; any previous URL stops working. */
export const createIcalSubscription = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(filtersInput)
  .handler(({ context, data }) => context.call((server) => server.createIcalSubscription(data)));

export const updateIcalSubscription = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(filtersInput)
  .handler(({ context, data }) => context.call((server) => server.updateIcalSubscription(data)));
