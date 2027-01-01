# heresy

A Vite+ monorepo.

- `apps/server`: one Node process with the API and the background jobs, on Effect and SQLite.
- `apps/telegram-bot`: the Telegram bot, a client of the server. It owns every user-facing text, including the notifications the server hands it.
- `apps/calendar`: the web calendar, a client of the server.
- `packages/contracts`: the schemas and Effect RPC groups the apps talk through. `ServerRpcs` is what the server answers, `TelegramBotRpcs` what the bot answers.
- `packages/shared`: translation-free modules shared by the apps.

## Commands

- `vp install`
- `vp run ready`
- `vp run dev`
- `vp run dev:calendar`
- `vp run dev:server`
- `vp run dev:telegram-bot`
- `vp run sync:repos`: fetch the reference checkouts of Effect and t3code into `.repos/`

The server and the bot need the environment in their `.env.example`; copy it to `.env`. Node runs their TypeScript directly, so they have no build.

## Deployment

Each app runs as one process: `server` and `telegram-bot` from their `Dockerfile`, the calendar on Cloudflare Workers. The server keeps its data and its job queue in the one SQLite file at `DATABASE_URL`, so run a single instance of it. The server and the bot call each other, over `TELEGRAM_BOT_URL` and `API_URL`, and share `BOT_API_SECRET`. The bot's port must not be public.
