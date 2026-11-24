# syntax=docker/dockerfile:1.7
# EVWRIT crouton admin, production image: one container with Caddy (:8080, Vue build + /api proxy)
# and the compiled NestJS/crouton backend (:3000, internal). The database is external (DATABASE_URL).
#
#   build    full workspace: install, generate Prisma client + zod types, build frontend + backend,
#            then `pnpm deploy --prod` the backend's runtime dependencies into /out
#   runtime  (default, published) node + tini + caddy, dist/ and the pruned node_modules only
#
#   docker build -t evwrit-crouton .            # builds the runtime stage
#
# Published by .github/workflows/image.yml through the GhentCDH shared ghcr-publish workflow (linux/amd64).
# Layout as in the BantuLex admin image (GhentCDH/BantuLex admin/Dockerfile).

ARG NODE_IMAGE=node:24.21.0-trixie-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV CI=true NX_DAEMON=false NX_NO_CLOUD=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0 npm_config_update_notifier=false
RUN corepack enable && corepack prepare pnpm@11.9.0 --activate
COPY . .
# generated/default is gitignored but part of the pnpm workspace: stub it, install, let crouton generate
# the Prisma client + zod types from the committed schema (--skip-pull: no database), install again to link.
RUN mkdir -p generated/default/client generated/default/types \
 && echo '{"name":"@crouton/generated-default-client","version":"0.0.1","private":true}' > generated/default/client/package.json \
 && echo '{"name":"@crouton/generated-default-types","version":"0.0.1","private":true}' > generated/default/types/package.json \
 && pnpm install --no-frozen-lockfile \
 && DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm exec crouton update resources --yes --skip-pull \
 && pnpm install --no-frozen-lockfile --prefer-offline
# Frontend → apps/frontend/dist. Backend → dist/apps/backend: every source file compiled to its own .js
# (crouton loads resources/*/hooks|repository|schema at runtime) plus the resource.json files.
RUN pnpm --filter @crouton/frontend build \
 && cd apps/backend && ../../node_modules/.bin/tsup
# Runtime dependencies of the backend only. @prisma/client pulls the Prisma CLI in as an (optional) peer,
# with its dev toolchain (Studio, PGlite, TypeScript, schema engines): not needed to run queries through
# the pg adapter, so they are removed, as are the base64 query compilers for other databases (the
# generated client loads its own .wasm). Small @prisma/* helpers (debug, driver-adapter-utils) stay:
# @prisma/adapter-pg requires them.
RUN pnpm --filter @crouton/backend deploy --prod --legacy /out \
 && cd /out/node_modules/.pnpm \
 && rm -rf prisma@* @prisma+dev@* @prisma+studio-core@* @electric-sql+* typescript@* effect@* @prisma+engines@* \
 && find . -path '*/@prisma/client/runtime/*' \( -name '*.wasm-base64.*' -o -name '*.map' \) -delete

FROM caddy:2 AS caddy

FROM ${NODE_IMAGE} AS runtime
ARG VERSION=unknown
ARG BUILD_SHA=unknown
LABEL org.opencontainers.image.title="EVWRIT crouton admin" \
      org.opencontainers.image.description="EVWRIT admin: crouton/NestJS API and Vue UI in one container" \
      org.opencontainers.image.source="https://github.com/GhentCDH/EVWRIT-Crouton" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${BUILD_SHA}"
# tini: PID 1, forwards signals to the entrypoint (which supervises node + caddy).
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production NODE_OPTIONS=--enable-source-maps CROUTON_SCHEMA_EDITOR=false \
    APP_VERSION=${VERSION} BUILD_SHA=${BUILD_SHA} BACKEND_PORT=3000 PORT=8080 \
    XDG_DATA_HOME=/data XDG_CONFIG_HOME=/config
WORKDIR /app
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /app/dist/apps/backend ./dist/apps/backend
# crouton.json (title) and crouton.enums.json are found by walking up from dist/apps/backend/app/resources.
COPY --from=build /app/crouton.json /app/crouton.enums.json ./
COPY --from=build /app/apps/frontend/dist /srv
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/entrypoint
RUN mkdir -p /data /config && chown -R node:node /srv /etc/caddy /data /config
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.BACKEND_PORT||3000)+'/crouton/status.json').then(r=>r.ok?fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health'):r).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/entrypoint"]
