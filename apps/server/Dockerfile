# syntax=docker/dockerfile:1
# Build context is the repo root (pnpm workspace):
#   docker build -f apps/server/Dockerfile .

ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@10.6.2
WORKDIR /repo

FROM base AS deps
# Toolchain for native modules (better-sqlite3) if no prebuilt binary matches.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/server/package.json apps/server/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY apps/server apps/server
RUN pnpm --filter @showrunner/server build

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 HOSTNAME=0.0.0.0 \
    DATABASE_PATH=/data/showrunner.db \
    MIGRATIONS_DIR=/app/apps/server/drizzle \
    AUTHORING_DOC_PATH=/app/docs/screen-authoring.md
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/server/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/server/.next/static ./apps/server/.next/static
COPY --from=build --chown=node:node /repo/apps/server/public ./apps/server/public
COPY --from=build --chown=node:node /repo/apps/server/drizzle ./apps/server/drizzle
COPY --chown=node:node docs/screen-authoring.md ./docs/screen-authoring.md
RUN mkdir -p /data && chown node:node /data
# Release tag (e.g. v0.3.0-beta.5), set by the release workflow; shown on the login page. Late so it only
# invalidates this layer. Unset (local and CI builds) hides it.
ARG APP_VERSION
ENV APP_VERSION=${APP_VERSION}
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/server/server.js"]
