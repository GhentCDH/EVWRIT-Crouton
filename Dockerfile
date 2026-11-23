# syntax=docker/dockerfile:1.7
# EVWRIT crouton admin: one image with the NestJS backend (port 3000, internal) behind Caddy (port 8080),
# which serves the Vue build and proxies /api/* to the backend.
#
#   docker build -t evwrit-crouton:latest --build-arg VERSION=$(git describe --always) --build-arg BUILD_SHA=$(git rev-parse HEAD) .
#
# The backend runs from source with tsx (as in dev): crouton-api loads each resource's hooks.ts /
# repository.ts at runtime from apps/backend/src/app/resources, so a bundled main.js alone is not enough.

ARG NODE_IMAGE=node:24-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NX_DAEMON=false npm_config_update_notifier=false
RUN corepack enable
COPY . .
# generated/default is gitignored but part of the pnpm workspace: stub it, install, generate the Prisma
# client + zod types from the committed schema with crouton (--skip-pull: no database), then install again to link them.
RUN mkdir -p generated/default/client generated/default/types \
 && echo '{"name":"@crouton/generated-default-client","version":"0.0.1","private":true}' > generated/default/client/package.json \
 && echo '{"name":"@crouton/generated-default-types","version":"0.0.1","private":true}' > generated/default/types/package.json \
 && pnpm install --no-frozen-lockfile \
 && DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm exec crouton update resources --yes --skip-pull \
 && pnpm install --no-frozen-lockfile --prefer-offline
RUN pnpm --filter @crouton/frontend build

FROM caddy:2 AS caddy

FROM ${NODE_IMAGE}
ARG VERSION=unknown
ARG BUILD_SHA=unknown
LABEL org.opencontainers.image.title="evwrit-crouton" \
      org.opencontainers.image.source="https://github.com/GhentCDH/EVWRIT-Crouton" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${BUILD_SHA}"
ENV NODE_ENV=production APP_VERSION=${VERSION} BUILD_SHA=${BUILD_SHA} BACKEND_PORT=3000 PORT=8080
WORKDIR /app
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=build /app /app
RUN mkdir -p /srv && cp -r apps/frontend/dist/. /srv/ \
 && rm -rf apps/frontend/dist apps/frontend/node_modules/.vite
RUN mkdir -p /etc/caddy /data /config && cp docker/Caddyfile /etc/caddy/Caddyfile \
 && chmod +x docker/entrypoint.sh \
 && chown -R node:node /srv /etc/caddy /data /config
USER node
ENV XDG_DATA_HOME=/data XDG_CONFIG_HOME=/config
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.BACKEND_PORT||3000)+'/crouton/status.json').then(r=>r.ok?fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health'):r).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/app/docker/entrypoint.sh"]
