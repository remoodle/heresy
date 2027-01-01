# Built from the repository root. Node runs the TypeScript source directly; only the translations
# are compiled. No dependency is native, so one install serves every platform.
FROM --platform=$BUILDPLATFORM node:24-alpine AS base
RUN corepack enable
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/telegram-bot/package.json ./apps/telegram-bot/
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/shared/package.json ./packages/shared/

FROM base AS translations
RUN pnpm install --frozen-lockfile --filter @heresy/telegram-bot
COPY apps/telegram-bot ./apps/telegram-bot
RUN pnpm --filter @heresy/telegram-bot paraglide:compile

FROM base AS app
RUN pnpm install --frozen-lockfile --prod --filter "@heresy/telegram-bot..."
COPY packages/contracts/src ./packages/contracts/src
COPY packages/shared/src ./packages/shared/src
COPY apps/telegram-bot/src ./apps/telegram-bot/src
COPY --from=translations /workspace/apps/telegram-bot/src/i18n ./apps/telegram-bot/src/i18n

FROM node:24-alpine
RUN apk add --no-cache tzdata \
    && ln -snf /usr/share/zoneinfo/Asia/Almaty /etc/localtime \
    && echo Asia/Almaty > /etc/timezone
COPY --from=app /workspace /workspace
WORKDIR /workspace/apps/telegram-bot

ENV NODE_ENV=production

# Listens on BOT_PORT, 3001 by default, for the server alone.
CMD ["node", "src/bin.ts"]
