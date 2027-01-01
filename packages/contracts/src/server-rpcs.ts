import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";
import * as Schema from "effect/Schema";
import { Account, AccountSettings, TelegramProfile } from "./account.ts";
import {
  BotAuthorization,
  FailureReporting,
  Session,
  SignIn,
  SignInSecret,
  SignInStatus,
  UserAuthorization,
} from "./auth.ts";
import { MoodleCalendar, MoodleCalendarUrl, MoodleError } from "./moodle.ts";
import { MyDuConnect, MyDuError, MyDuPeriod, MyDuSchedule } from "./my-du.ts";
import { CalendarFilter, IcalSubscription, SubscriptionNotFound } from "./schedule.ts";

/** Where the server answers `ServerRpcs`, over HTTP as JSON. */
export const SERVER_RPC_PATH = "/api/rpc";

// Web sign-in. Calls without a session are expected here, so none needs one.
const SessionRpcs = RpcGroup.make(
  Rpc.make("getSession", { success: Session }),
  Rpc.make("startSignIn", { success: SignIn }),
  Rpc.make("pollSignIn", { payload: { pollSecret: SignInSecret }, success: SignInStatus }),
  Rpc.make("signOut"),
);

const BotRpcs = RpcGroup.make(
  // Connecting Moodle or My DU is how users register; the profile keeps the shown name current.
  Rpc.make("registerUser", { payload: TelegramProfile, success: Account }),
  // False when the code is unknown, expired or already approved.
  Rpc.make("approveSignIn", {
    payload: { code: SignInSecret, profile: TelegramProfile },
    success: Schema.Boolean,
  }),
).middleware(BotAuthorization);

const UserRpcs = RpcGroup.make(
  Rpc.make("getAccount", { success: Account }),
  Rpc.make("updateAccount", { payload: AccountSettings, success: Account, error: MyDuError }),
  Rpc.make("deleteAccount"),

  Rpc.make("getSchedule", { success: MyDuSchedule }),
  // The Microsoft sign-in link, whose final address the user sends to `connectMyDu`.
  Rpc.make("startMyDuSignIn", {
    success: Schema.Struct({ url: Schema.String, expiresAt: Schema.Number }),
  }),
  Rpc.make("connectMyDu", { payload: MyDuConnect, success: MyDuSchedule, error: MyDuError }),
  Rpc.make("changeMyDuPeriod", { payload: MyDuPeriod, success: MyDuSchedule, error: MyDuError }),
  Rpc.make("syncMyDu", { success: MyDuSchedule, error: MyDuError }),
  Rpc.make("disconnectMyDu", { success: MyDuSchedule }),

  // Read live from the user's export on every call.
  Rpc.make("getMoodleCalendar", { success: MoodleCalendar, error: MoodleError }),
  Rpc.make("connectMoodle", {
    payload: { url: MoodleCalendarUrl },
    success: MoodleCalendar,
    error: MoodleError,
  }),
  Rpc.make("disconnectMoodle", { success: MoodleCalendar }),

  Rpc.make("getIcalSubscription", { success: Schema.NullOr(IcalSubscription) }),
  // Issues a new URL; any previous URL stops working.
  Rpc.make("createIcalSubscription", {
    payload: { filters: CalendarFilter },
    success: IcalSubscription,
  }),
  Rpc.make("updateIcalSubscription", {
    payload: { filters: CalendarFilter },
    error: SubscriptionNotFound,
  }),
).middleware(UserAuthorization);

/** What the web calendar's server and the Telegram bot call on the server. */
export class ServerRpcs extends SessionRpcs.merge(BotRpcs, UserRpcs).middleware(FailureReporting) {}
