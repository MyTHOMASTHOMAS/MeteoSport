# syntax=docker/dockerfile:1

FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/package.json
COPY server/package.json server/package.json
COPY web/package.json web/package.json
COPY e2e/package.json e2e/package.json

RUN npm ci

FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared ./shared
COPY server/package.json server/tsconfig.json ./server/
COPY server/src ./server/src
COPY server/migrations ./server/migrations
COPY server/data ./server/data
COPY server/assets ./server/assets

RUN mkdir -p /app/reports

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/sante').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["sh", "-c", "./node_modules/.bin/tsx server/src/cli/migrate.cli.ts && ./node_modules/.bin/tsx server/src/cli/seed-parameters.cli.ts && exec ./node_modules/.bin/tsx server/src/index.ts"]
