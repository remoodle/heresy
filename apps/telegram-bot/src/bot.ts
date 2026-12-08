import { hydrate } from "@grammyjs/hydrate";
import { Bot, MemorySessionStorage, session } from "grammy";
import type { Context, SessionData } from "./context";
import { clearMessageCallback } from "./callback-data";
import { logger } from "./logger";
import { coursesFeature } from "./features/courses";
import { deadlinesFeature } from "./features/deadlines";
import { myDuFeature } from "./features/my-du";
import { scheduleFeature } from "./features/schedule";
import { settingsFeature } from "./features/settings";
import { startFeature } from "./features/start";

export function createBot(token: string) {
  const bot = new Bot<Context>(token);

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

  bot.catch((error) => {
    logger
      .withMetadata({
        module: "bot",
        operation: "update",
        update: error.ctx.update,
      })
      .withError(error.error instanceof Error ? error.error : new Error(String(error.error)))
      .error("bot update failed");
    error.ctx.answerCallbackQuery().catch(() => {});
  });

  return bot;
}
