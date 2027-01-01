import { MyDuConnect, MyDuPeriod } from "@heresy/contracts/my-du";
import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session-middleware";
import { validate } from "./validate";

export const getMyDuSchedule = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.getSchedule()));

/** Returns the Microsoft sign-in link whose final address the user pastes into `connectMyDu`. */
export const startMyDuSignIn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.startMyDuSignIn()));

export const connectMyDu = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(validate(MyDuConnect))
  .handler(({ context, data }) => context.call((server) => server.connectMyDu(data)));

export const changeMyDuPeriod = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(validate(MyDuPeriod))
  .handler(({ context, data }) => context.call((server) => server.changeMyDuPeriod(data)));

export const syncMyDu = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.syncMyDu()));

export const disconnectMyDu = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(({ context }) => context.call((server) => server.disconnectMyDu()));
