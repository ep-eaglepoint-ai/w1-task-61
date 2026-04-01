FROM node:22-alpine AS build
WORKDIR /app

RUN set -eux; corepack enable; for attempt in 1 2 3 4 5; do corepack prepare pnpm@10.33.0 --activate && break || sleep 5; done

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
COPY shared/package.json ./shared/package.json

RUN set -eux; for attempt in 1 2 3 4 5; do pnpm install --frozen-lockfile && break || sleep 5; done

COPY frontend ./frontend
COPY shared ./shared

RUN pnpm --filter @leaseops/frontend build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
