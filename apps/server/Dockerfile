# Built from the repository root. Node runs the TypeScript source directly: there is no build, and
# no dependency is native, so one install serves every platform.
FROM --platform=$BUILDPLATFORM node:24-alpine AS deps
RUN corepack enable
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/shared/package.json ./packages/shared/
RUN pnpm install --frozen-lockfile --prod --filter "@heresy/server..."
COPY packages/contracts/src ./packages/contracts/src
COPY packages/shared/src ./packages/shared/src
COPY apps/server/migrations ./apps/server/migrations
COPY apps/server/src ./apps/server/src

FROM node:24-alpine
RUN apk add --no-cache tzdata \
    && ln -snf /usr/share/zoneinfo/Asia/Almaty /etc/localtime \
    && echo Asia/Almaty > /etc/timezone
COPY --from=deps /workspace /workspace
WORKDIR /workspace/apps/server

ENV NODE_ENV=production

# Listens on API_PORT, 3000 by default.
CMD ["node", "src/bin.ts"]
