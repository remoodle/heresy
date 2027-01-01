import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

/** What the environment told the bot. */
export class BotConfig extends Context.Service<
  BotConfig,
  {
    readonly telegramToken: Redacted.Redacted;
    /** Where the bot answers `TelegramBotRpcs`. Only the server may reach it. */
    readonly port: number;
    /** Where the server answers `ServerRpcs`. It owns every account and connection. */
    readonly serverUrl: string;
    /** Shared with the server: each side proves itself to the other with it. */
    readonly secret: Redacted.Redacted;
    /** Public origin of the web calendar, linked from the menu. */
    readonly calendarUrl: string;
    readonly roomPhotosUrl: string;
  }
>()("@heresy/telegram-bot/config/BotConfig") {}

// An empty secret, as in a copied `.env.example`, would let anyone in.
const Secret = Schema.RedactedFromValue(Schema.NonEmptyString);

const config = Config.all({
  telegramToken: Config.schema(Secret, "TELEGRAM_BOT_TOKEN"),
  port: Config.Port("BOT_PORT").pipe(Config.withDefault(3001)),
  serverUrl: Config.NonEmptyString("API_URL").pipe(Config.withDefault("http://localhost:3000")),
  secret: Config.schema(Secret, "BOT_API_SECRET"),
  calendarUrl: Config.NonEmptyString("CALENDAR_URL").pipe(
    Config.withDefault("http://localhost:5173"),
  ),
  roomPhotosUrl: Config.NonEmptyString("CABGEN_CDN_URL").pipe(
    Config.withDefault("https://cabgen.remoodle.app"),
  ),
});

export const layer = Layer.effect(BotConfig, Effect.map(config, BotConfig.of));
