import { ChatUnreachable, TelegramUnavailable } from "@heresy/contracts/bot-rpcs";
import type { Notification } from "@heresy/contracts/bot-rpcs";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as RateLimiter from "effect/persistence/RateLimiter";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { GrammyError } from "grammy";
import type { ApiClientOptions } from "grammy";
import { createBot } from "./bot.ts";
import { BOT_COMMANDS } from "./commands.ts";
import * as BotConfig from "./config.ts";
import { renderNotification } from "./format/notification.ts";
import * as RemoodleServer from "./RemoodleServer.ts";

/** Receiving updates stopped, such as for a revoked token or a second instance of the bot. */
export class TelegramPollingError extends Schema.TaggedError<TelegramPollingError>()(
  "TelegramPollingError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "The bot stopped receiving updates";
  }
}

/** The bot's account in Telegram. */
export class Telegram extends Context.Service<
  Telegram,
  {
    /** Answers updates until interrupted. */
    readonly run: Effect.Effect<void, TelegramPollingError>;
    readonly notify: (
      chatId: number,
      notification: Notification,
    ) => Effect.Effect<void, ChatUnreachable | TelegramUnavailable>;
  }
>()("@heresy/telegram-bot/Telegram") {}

const toNotifyError = (cause: unknown) => {
  if (!(cause instanceof GrammyError)) {
    return new TelegramUnavailable({ description: "the request failed" });
  }

  const { description, error_code: code } = cause;

  // 429 asks to slow down and 5xx is Telegram's own trouble. Everything else, such as a user who
  // blocked the bot, stays true however often the message is sent.
  return code === 429 || code >= 500
    ? new TelegramUnavailable({ description })
    : new ChatUnreachable({ description });
};

const make = (client?: ApiClientOptions) =>
  Effect.gen(function* () {
    const config = yield* BotConfig.BotConfig;
    const server = yield* RemoodleServer.RemoodleServer;
    const withRateLimit = yield* RateLimiter.makeWithRateLimiter;
    const context = yield* Effect.context<never>();

    const bot = createBot({
      token: Redacted.value(config.telegramToken),
      client,
      links: { calendar: config.calendarUrl, roomPhotos: config.roomPhotosUrl },
      callServer: (telegramId, use) =>
        Effect.runPromiseWith(context)(server.callAs(telegramId, use)),
      onError: (error, updateId) => {
        Effect.runForkWith(context)(
          Effect.logError("An update failed", error).pipe(Effect.annotateLogs({ updateId })),
        );
      },
    });

    return Telegram.of({
      run: Effect.tryPromise({
        try: async () => {
          await bot.api.setMyCommands(BOT_COMMANDS);
          await bot.start({
            onStart: ({ username }) => {
              Effect.runForkWith(context)(Effect.logInfo(`Answering updates as @${username}`));
            },
          });
        },
        catch: (cause) => new TelegramPollingError({ cause }),
      }).pipe(
        // Confirms the updates answered so far, so a restart does not answer them again.
        Effect.onInterrupt(() => Effect.ignore(Effect.tryPromise(() => bot.stop()))),
      ),

      notify: Effect.fn("Telegram.notify")(
        function* (chatId, notification) {
          const { text, keyboard } = renderNotification(notification, new Date());

          yield* Effect.tryPromise({
            try: () =>
              bot.api.sendMessage(chatId, text, {
                parse_mode: "HTML",
                link_preview_options: { is_disabled: true },
                reply_markup: keyboard,
              }),
            catch: toNotifyError,
          });
        },
        // Telegram allows about 30 messages per second across all chats.
        withRateLimit({
          key: "telegram",
          limit: 30,
          window: "1 second",
          algorithm: "token-bucket",
          onExceeded: "delay",
        }),
        Effect.catchTag("RateLimiterError", Effect.die),
      ),
    });
  });

export const layerWith = (client?: ApiClientOptions) =>
  Layer.effect(Telegram, make(client)).pipe(
    Layer.provide(RateLimiter.layer.pipe(Layer.provide(RateLimiter.layerStoreMemory))),
  );

export const layer = layerWith();
