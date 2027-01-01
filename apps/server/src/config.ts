import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

/** What the environment told the server. */
export class ServerConfig extends Context.Service<
  ServerConfig,
  {
    readonly port: number;
    /** Public origin of the server, used in iCal subscription links. */
    readonly publicUrl: string;
    /** The SQLite file. */
    readonly databasePath: string;
    /** The bot in Telegram, for links to web sign-in and connection screens. */
    readonly botLink: string;
    /** Where the bot answers `TelegramBotRpcs`. */
    readonly botUrl: string;
    /** Shared with the bot: each side proves itself to the other with it. */
    readonly botSecret: Redacted.Redacted;
    /** Encrypts stored My DU tokens. Changing it disconnects every My DU connection. */
    readonly encryptionKey: Redacted.Redacted;
  }
>()("@heresy/server/config/ServerConfig") {}

// An empty secret, as in a copied `.env.example`, would let anyone in.
const Secret = Schema.RedactedFromValue(Schema.NonEmptyString);

const config = Config.all({
  port: Config.Port("API_PORT").pipe(Config.withDefault(3000)),
  publicUrl: Config.NonEmptyString("API_URL").pipe(Config.withDefault("http://localhost:3000")),
  databasePath: Config.NonEmptyString("DATABASE_URL").pipe(Config.withDefault("./remoodle.db")),
  botLink: Config.NonEmptyString("TELEGRAM_BOT_USERNAME").pipe(
    Config.withDefault("feathermoodbot"),
    Config.map((username) => `https://t.me/${username}`),
  ),
  botUrl: Config.NonEmptyString("TELEGRAM_BOT_URL").pipe(
    Config.withDefault("http://localhost:3001"),
  ),
  botSecret: Config.schema(Secret, "BOT_API_SECRET"),
  encryptionKey: Config.schema(Secret, "ENCRYPTION_KEY"),
});

export const layer = Layer.effect(ServerConfig, Effect.map(config, ServerConfig.of));
