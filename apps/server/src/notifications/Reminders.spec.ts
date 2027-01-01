import { ChatUnreachable, TelegramUnavailable } from "@heresy/contracts/bot-rpcs";
import type { Notification } from "@heresy/contracts/bot-rpcs";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as TestClock from "effect/testing/TestClock";
import * as WorkflowEngine from "effect/workflow/WorkflowEngine";
import { layerTestConfig } from "../config.fixture.ts";
import * as Moodle from "../moodle/Moodle.ts";
import * as CalendarEvents from "../persistence/CalendarEvents.ts";
import * as Database from "../persistence/Database.ts";
import * as MyDuConnections from "../persistence/MyDuConnections.ts";
import * as SentNotifications from "../persistence/SentNotifications.ts";
import * as Users from "../persistence/Users.ts";
import * as DeliverNotification from "./DeliverNotification.ts";
import * as Reminders from "./Reminders.ts";
import * as TelegramBot from "./TelegramBot.ts";

const now = DateTime.makeUnsafe("2026-09-13T12:00:00Z");

// Due in two hours.
const feed = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "UID:1@moodle",
  "SUMMARY:Assignment 1 is due",
  "DTSTART:20260913T140000Z",
  "DTEND:20260913T140000Z",
  "CATEGORIES:Physics | Teacher",
  "END:VEVENT",
  "END:VCALENDAR",
  "",
].join("\r\n");

const layerMoodleFeed = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.succeed(HttpClientResponse.fromWeb(request, new Response(feed))),
  ),
);

/** One user with a deadline reminder due, and a bot that fails as told before it delivers. */
const setup = (failures: Array<ChatUnreachable | TelegramUnavailable>) => {
  const attempts: Array<Notification> = [];

  const layerBot = Layer.succeed(TelegramBot.TelegramBot, {
    send: (_, notification) =>
      Effect.suspend(() => {
        attempts.push(notification);

        const failure = failures.shift();

        return failure ? Effect.fail(failure) : Effect.void;
      }),
  });

  const layer = Layer.merge(Reminders.layer, DeliverNotification.layer).pipe(
    Layer.provideMerge(Moodle.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        Users.layer,
        CalendarEvents.layer,
        MyDuConnections.layer,
        SentNotifications.layer,
      ),
    ),
    Layer.provide([
      Database.layer.pipe(Layer.provide(NodeServices.layer)),
      layerMoodleFeed,
      layerBot,
    ]),
    Layer.provide(layerTestConfig),
    Layer.provideMerge(WorkflowEngine.layerMemory),
  );

  const prepare = Effect.gen(function* () {
    yield* TestClock.setTime(now.epochMilliseconds);

    const users = yield* Users.Users;
    const { id } = yield* users.upsertByTelegramId(42, { name: "Ada", username: null });

    yield* users.update(id, {
      moodleCalendarUrl: "https://moodle.example/export",
      deadlinesEnabled: true,
      thresholds: ["PT3H"],
    });
  });

  return { attempts, layer, prepare };
};

it.effect("waits out a bot that is down, then tells a deadline once", () => {
  const { attempts, layer, prepare } = setup([
    new TelegramUnavailable({ description: "restarting" }),
    new TelegramUnavailable({ description: "restarting" }),
  ]);

  return Effect.gen(function* () {
    yield* prepare;

    const { checkDeadlines } = yield* Reminders.Reminders;

    yield* checkDeadlines;
    yield* TestClock.adjust(Duration.minutes(1));
    assert.lengthOf(attempts, 3);

    yield* checkDeadlines;
    yield* TestClock.adjust(Duration.hours(1));
    assert.lengthOf(attempts, 3);
    assert.strictEqual(attempts[2]?.kind, "deadlines");
  }).pipe(Effect.provide(layer));
});

it.effect("gives up when the user blocked the bot", () => {
  const { attempts, layer, prepare } = setup([new ChatUnreachable({ description: "blocked" })]);

  return Effect.gen(function* () {
    yield* prepare;
    yield* Effect.flatMap(Reminders.Reminders, ({ checkDeadlines }) => checkDeadlines);
    yield* TestClock.adjust(Duration.hours(1));
    assert.lengthOf(attempts, 1);
  }).pipe(Effect.provide(layer));
});

it.effect("does not tell a deadline that has passed", () => {
  const { attempts, layer, prepare } = setup(
    Array.from({ length: 1000 }, () => new TelegramUnavailable({ description: "down" })),
  );

  return Effect.gen(function* () {
    yield* prepare;
    yield* Effect.flatMap(Reminders.Reminders, ({ checkDeadlines }) => checkDeadlines);
    yield* TestClock.adjust(Duration.hours(2));

    const before = attempts.length;

    yield* TestClock.adjust(Duration.hours(5));
    assert.lengthOf(attempts, before);
  }).pipe(Effect.provide(layer));
});
