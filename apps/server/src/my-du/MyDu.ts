import { MyDuError } from "@heresy/contracts/my-du";
import type { MyDuPeriod, MyDuSchedule } from "@heresy/contracts/my-du";
import { studyYearOf } from "@heresy/shared/my-du/period";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Scope from "effect/Scope";
import * as ServerConfig from "../config.ts";
import { decryptSecret, encryptSecret } from "../crypto.ts";
import type { DatabaseError } from "../persistence/Database.ts";
import * as MyDuConnections from "../persistence/MyDuConnections.ts";
import * as MyDuClient from "./MyDuClient.ts";
import { Credentials } from "./schemas.ts";

const LOGIN_TTL = Duration.minutes(10);

const SYNC_LEASE = Duration.minutes(12);

const SYNC_INTERVAL = Duration.hours(24);

// Manual syncs are throttled so a double click does not hit My DU twice.
const MANUAL_SYNC_COOLDOWN = Duration.minutes(1);

/** A user's classes from My DU, the university's student portal. */
export class MyDu extends Context.Service<
  MyDu,
  {
    readonly read: (userId: number) => Effect.Effect<MyDuSchedule, DatabaseError>;
    /**
     * My DU only accepts its own Microsoft app registration, so the user signs in there and sends
     * the final redirect address back.
     */
    readonly startSignIn: (
      userId: number,
    ) => Effect.Effect<{ readonly url: string; readonly expiresAt: number }, DatabaseError>;
    readonly connect: (
      userId: number,
      callbackUrl: string,
      period: MyDuPeriod,
    ) => Effect.Effect<MyDuSchedule, MyDuError | DatabaseError>;
    /** Keeps the credentials; classes from the previous period are dropped. */
    readonly changePeriod: (
      userId: number,
      period: MyDuPeriod,
    ) => Effect.Effect<MyDuSchedule, MyDuError | DatabaseError>;
    readonly requestSync: (
      userId: number,
    ) => Effect.Effect<MyDuSchedule, MyDuError | DatabaseError>;
    readonly disconnect: (userId: number) => Effect.Effect<MyDuSchedule, DatabaseError>;
    /**
     * Refreshes connections whose last attempt is older than a day, so each one refreshes about
     * once a day and new ones spread out naturally.
     */
    readonly syncDue: Effect.Effect<void, DatabaseError>;
  }
>()("@heresy/server/my-du/MyDu") {}

/** The login code in the address My DU sent the user to after Microsoft sign-in. */
const parseCallback = (callbackUrl: string, state: string) => {
  const url = URL.parse(callbackUrl);

  if (!url) {
    return Effect.fail(new MyDuError({ reason: "invalidLink" }));
  }

  const fragment = new URLSearchParams(url.hash.slice(1));

  if (
    url.origin !== MyDuClient.MY_DU_ORIGIN ||
    url.pathname !== "/login" ||
    url.username ||
    url.password ||
    url.search ||
    fragment.get("state") !== state
  ) {
    return Effect.fail(new MyDuError({ reason: "otherLink" }));
  }

  const code = fragment.get("code");

  return code && code.length <= 16_000
    ? Effect.succeed(code)
    : Effect.fail(new MyDuError({ reason: "missingCode" }));
};

const toSettings = (period: MyDuPeriod) => ({
  term: period.term,
  firstWeekStart: period.firstWeekStart,
  studyYear: studyYearOf(period.firstWeekStart),
});

const CredentialsJson = Schema.fromJsonString(Credentials);

const make = Effect.gen(function* () {
  const { encryptionKey } = yield* ServerConfig.ServerConfig;
  const connections = yield* MyDuConnections.MyDuConnections;
  const client = yield* MyDuClient.MyDuClient;
  const scope = yield* Scope.Scope;

  const secretContext = (userId: number) => ({
    key: Redacted.value(encryptionKey),
    purpose: "my-du-credentials",
    owner: String(userId),
  });

  const encryptCredentials = (credentials: Credentials, userId: number) =>
    encryptSecret(JSON.stringify(credentials), secretContext(userId));

  // Fails only if the key changed or the row was tampered with; either way the user reconnects.
  const decryptCredentials = (value: string, userId: number) =>
    Effect.try({
      try: () => decryptSecret(value, secretContext(userId)),
      catch: () => new MyDuClient.MyDuRequestError({ reason: "credentialsRejected" }),
    }).pipe(
      Effect.flatMap(Schema.decodeEffect(CredentialsJson)),
      Effect.mapError(
        () =>
          new MyDuClient.MyDuRequestError({
            reason: "credentialsRejected",
            detail: "stored credentials are unreadable",
          }),
      ),
    );

  const read = Effect.fn("MyDu.read")(function* (userId: number) {
    const row = yield* connections.find(userId);

    return {
      connection: row
        ? {
            connected: row.credentials !== null,
            studyYear: row.studyYear,
            term: row.term,
            firstWeekStart: row.firstWeekStart,
            lastSyncedAt: row.lastSyncedAt?.getTime() ?? null,
            syncError: row.syncError,
          }
        : null,
      events: row?.events ?? [],
    };
  });

  const syncUnderLease = Effect.fn("MyDu.syncUnderLease")(function* (
    row: MyDuConnections.MyDuConnection,
    lease: MyDuConnections.SyncLease,
  ) {
    if (row.credentials === null) {
      return;
    }

    const events = yield* client.fetchSchedule({
      credentials: yield* decryptCredentials(row.credentials, row.userId),
      settings: row,
      onCredentials: (credentials) =>
        connections.updateCredentials(
          lease,
          credentials && encryptCredentials(credentials, row.userId),
        ),
    });

    yield* connections.saveSchedule(lease, events);
    yield* Effect.logInfo("My DU sync complete").pipe(
      Effect.annotateLogs({ eventCount: events.length }),
    );
  });

  // Failures are stored on the connection and shown to the user; saved classes stay.
  const sync = Effect.fn("MyDu.sync")(
    function* (userId: number) {
      const now = yield* DateTime.now;
      const lease = { userId, until: now.epochMilliseconds + Duration.toMillis(SYNC_LEASE) };

      yield* Effect.acquireUseRelease(
        connections.acquireLease(lease),
        (row) =>
          row
            ? syncUnderLease(row, lease).pipe(
                Effect.catchTag("MyDuRequestError", (error) =>
                  Effect.logWarning("My DU sync failed").pipe(
                    Effect.annotateLogs({
                      reason: error.reason,
                      status: error.status,
                      detail: error.detail,
                    }),
                    Effect.andThen(connections.saveSyncError(lease, error.message)),
                  ),
                ),
              )
            : Effect.void,
        (row) => (row ? Effect.ignore(connections.releaseLease(lease)) : Effect.void),
      );
    },
    (effect, userId) => Effect.annotateLogs(effect, { userId }),
  );

  // A sync a user asked for goes on when they close the page; only a shutdown stops it.
  const syncNow = (userId: number) =>
    Effect.flatMap(Effect.forkIn(sync(userId), scope), Fiber.join);

  return MyDu.of({
    read,

    startSignIn: Effect.fn("MyDu.startSignIn")(function* (userId) {
      const state = crypto.randomUUID();
      const expiresAt = DateTime.toDateUtc(DateTime.addDuration(yield* DateTime.now, LOGIN_TTL));

      yield* connections.saveLoginRequest(userId, state, expiresAt);

      const url = new URL(
        "https://login.microsoftonline.com/158f15f3-83e0-4906-824c-69bdc50d9d61/oauth2/v2.0/authorize",
      );

      url.search = new URLSearchParams({
        client_id: "9f15860b-4243-4610-845e-428dc4ae43a8",
        response_type: "code",
        redirect_uri: `${MyDuClient.MY_DU_ORIGIN}/login`,
        response_mode: "fragment",
        scope: "offline_access user.read mail.read",
        state,
      }).toString();

      return { url: url.href, expiresAt: expiresAt.getTime() };
    }),

    connect: Effect.fn("MyDu.connect")(function* (userId, callbackUrl, period) {
      const now = yield* DateTime.nowAsDate;
      const pending = yield* connections.findLoginRequest(userId);

      if (!pending || pending.expiresAt < now) {
        return yield* new MyDuError({ reason: "requestExpired" });
      }

      const code = yield* parseCallback(callbackUrl, pending.state);

      // The code works once, so what it was exchanged for must be saved.
      yield* Effect.uninterruptible(
        Effect.gen(function* () {
          const credentials = yield* client.exchangeLoginCode(code).pipe(
            Effect.tapError((error) =>
              Effect.logWarning("My DU login exchange failed").pipe(
                Effect.annotateLogs({
                  userId,
                  reason: error.reason,
                  status: error.status,
                  detail: error.detail,
                }),
              ),
            ),
            Effect.mapError(
              (error) =>
                new MyDuError({
                  reason: error.reason === "unreachable" ? "unreachable" : "rejected",
                }),
            ),
          );

          if (!(yield* connections.consumeLoginRequest(userId, pending.state))) {
            return yield* new MyDuError({ reason: "requestUsed" });
          }

          yield* connections.replace(
            userId,
            encryptCredentials(credentials, userId),
            toSettings(period),
          );
        }),
      );

      yield* syncNow(userId);

      return yield* read(userId);
    }),

    changePeriod: Effect.fn("MyDu.changePeriod")(function* (userId, period) {
      const row = yield* connections.find(userId);

      // Without a working login the old classes would be cleared with nothing to replace them.
      if (!row?.credentials) {
        return yield* new MyDuError({ reason: "disconnected" });
      }

      yield* connections.updateSettings(userId, toSettings(period));
      yield* syncNow(userId);

      return yield* read(userId);
    }),

    requestSync: Effect.fn("MyDu.requestSync")(function* (userId) {
      const row = yield* connections.find(userId);

      if (!row?.credentials) {
        return yield* new MyDuError({ reason: "notConnected" });
      }

      const now = yield* DateTime.now;

      if (
        !row.lastAttemptAt ||
        row.lastAttemptAt.getTime() <
          now.epochMilliseconds - Duration.toMillis(MANUAL_SYNC_COOLDOWN)
      ) {
        yield* syncNow(userId);
      }

      return yield* read(userId);
    }),

    disconnect: Effect.fn("MyDu.disconnect")(function* (userId) {
      yield* connections.disconnect(userId);

      return yield* read(userId);
    }),

    syncDue: Effect.gen(function* () {
      const now = yield* DateTime.now;

      const due = yield* connections.listSyncDue(
        DateTime.toDateUtc(DateTime.subtractDuration(now, SYNC_INTERVAL)),
      );

      yield* Effect.forEach(due, sync, { concurrency: 5, discard: true });
    }).pipe(Effect.withSpan("MyDu.syncDue")),
  });
});

export const layer = Layer.effect(MyDu, make);
