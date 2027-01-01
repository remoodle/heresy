import { hydrate } from "@grammyjs/hydrate";
import { Bot, MemorySessionStorage, session } from "grammy";
import type { ApiClientOptions } from "grammy";
import { clearMessageCallback } from "./callback-data.ts";
import type { BotFlavor, Context, SessionData } from "./context.ts";
import { coursesFeature } from "./features/courses.ts";
import { deadlinesFeature } from "./features/deadlines.ts";
import { myDuFeature } from "./features/my-du.ts";
import { scheduleFeature } from "./features/schedule.ts";
import { settingsFeature } from "./features/settings.ts";
import { startFeature } from "./features/start.ts";
import type { ServerClient } from "./RemoodleServer.ts";
import type * as Effect from "effect/Effect";

export type BotOptions = {
  readonly token: string;
  readonly client?: ApiClientOptions;
  readonly links: BotFlavor["links"];
  readonly callServer: <A, E>(
    telegramId: number,
    use: (server: ServerClient) => Effect.Effect<A, E>,
  ) => Promise<A>;
  readonly onError: (error: unknown, updateId: number) => void;
};

/** The bot and everything it answers. */
export function createBot({ token, client, links, callServer, onError }: BotOptions) {
  const bot = new Bot<Context>(token, { client });

  bot.use((ctx, next) => {
    ctx.links = links;
    ctx.callServer = (use) =>
      ctx.from
        ? callServer(ctx.from.id, use)
        : Promise.reject(new Error("The update has no sender"));

    return next();
  });

  bot.use(
    session({
      initial: (): SessionData => ({}),
      storage: new MemorySessionStorage<SessionData>(),
      getSessionKey: (ctx) => ctx.chat?.id.toString(),
    }),
  );

  bot.use(hydrate());

  // Before `start`, which answers every other `/start` payload.
  bot.use(myDuFeature);
  bot.use(startFeature);
  bot.use(deadlinesFeature);
  bot.use(settingsFeature);
  bot.use(coursesFeature);
  bot.use(scheduleFeature);

  bot.callbackQuery(clearMessageCallback, async (ctx) => {
    try {
      await ctx.deleteMessage();
    } catch {
      await ctx.editMessageReplyMarkup().catch(() => {});
    }

    await ctx.answerCallbackQuery();
  });

  bot.catch(({ ctx, error }) => {
    onError(error, ctx.update.update_id);
    ctx.answerCallbackQuery().catch(() => {});
  });

  return bot;
}
