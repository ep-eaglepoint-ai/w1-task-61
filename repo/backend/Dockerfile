FROM node:22-alpine AS build
WORKDIR /app

RUN set -eux; corepack enable; for attempt in 1 2 3 4 5; do corepack prepare pnpm@10.33.0 --activate && break || sleep 5; done

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY backend/package.json ./backend/package.json
COPY shared/package.json ./shared/package.json

RUN set -eux; for attempt in 1 2 3 4 5; do pnpm install --frozen-lockfile && break || sleep 5; done

COPY backend ./backend
COPY shared ./shared

RUN pnpm --filter @leaseops/backend build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

RUN set -eux; corepack enable; for attempt in 1 2 3 4 5; do corepack prepare pnpm@10.33.0 --activate && break || sleep 5; done

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY backend/package.json ./backend/package.json

RUN set -eux; for attempt in 1 2 3 4 5; do pnpm install --filter @leaseops/backend --prod --frozen-lockfile && break || sleep 5; done

COPY --from=build /app/backend/dist ./backend/dist
COPY backend/migrations ./backend/migrations
COPY backend/seeds ./backend/seeds

EXPOSE 3000

CMD ["node", "backend/dist/server.js"]
