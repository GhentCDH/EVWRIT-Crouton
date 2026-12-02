# Deploying the EVWRIT crouton admin

The admin ships as **one Docker image**, `ghcr.io/ghentcdh/evwrit-crouton`, built from the `runtime` stage of `Dockerfile`. It is about 450 MB.

| Inside the container | Port | Notes |
|---|---|---|
| Caddy | 8080 (exposed) | Serves the Vue build from `/srv` and proxies `/api/*` (with the `/api` prefix stripped) to the backend. Optional basic auth. |
| NestJS backend (crouton-api) | 3000 (internal) | Compiled JS: `node dist/apps/backend/main.js`. |
| tini | PID 1 | Forwards signals. If node or Caddy exits, the container stops, and `restart: unless-stopped` restarts it. |

PostgreSQL is **not** in the image. Point `DATABASE_URL` at a database that holds the EVWRIT schema. The app runs no migrations.

## How the image is built

The Dockerfile has two stages, the same layout as the BantuLex admin:

- **`build`** uses the full workspace:
  1. `pnpm install --frozen-lockfile`, then `crouton generate`, which generates the Prisma client and zod types from `prisma/default/schema.prisma` without a database. The client is not a workspace package, so `pnpm deploy` doesn't include it: the runtime stage copies `generated/default/client` into `node_modules/@crouton/generated-default-client`.
  2. Vite builds the frontend.
  3. `tsup` builds the backend (`apps/backend/tsup.config.ts`).
     - Every backend source file is compiled to its **own** `.js` file, keeping the `src/` layout, and the `resource.json` files are copied next to them. Crouton loads each resource's `hooks` / `repository` / `schema` module at runtime, trying `.ts` first and then `.js`.
     - Relative imports stay `require('./x.js')`, so each module is loaded once, as in dev.
     - The generated zod types are compiled once, to `generated-types.js`.
     - The data-source `index.js` exports the Prisma client directly. Crouton loads data sources with `import()`, which would otherwise wrap a CommonJS module in `{ default: … }`.
  4. `pnpm deploy --prod` collects the backend's runtime dependencies. The Prisma CLI and its toolchain arrive as an optional peer of `@prisma/client` (Studio, PGlite, TypeScript, schema engines) and are removed, along with the query compilers for other databases.
- **`runtime`** contains only node, tini, the Caddy binary, `dist/`, the pruned `node_modules`, `crouton.json` / `crouton.enums.json` and the frontend build.

Local build, for testing (it produces your machine's architecture; CI builds amd64):
```sh
docker build -t evwrit-crouton:local .
```

## Publishing (GitHub Actions)

`.github/workflows/image.yml` calls the org's shared workflow `GhentCDH/.github/.github/workflows/ghcr-publish.yaml@v1` with `target: runtime` and `platforms: linux/amd64`:

| Trigger | Image tags |
|---|---|
| tag `v1.2.3` | `1.2.3`, `1.2`, `1`, `latest` (no `latest` for pre-releases) |
| push to `main` | `main` |
| pull request | build only, no push |

To make a release: `git tag v1.0.0 && git push origin v1.0.0`.

The repository is private, so the GHCR package is private too:
- **Pulling:** a host needs `docker login ghcr.io -u <user>` with a classic personal access token that has `read:packages`. GHCR does not accept fine-grained tokens.
- **If a push fails with 403:** in the package settings (GitHub → GhentCDH → Packages → evwrit-crouton → Manage Actions access), give this repository Write access.

## Security: there is no login

Anyone who can reach the app can create, edit and delete EVWRIT records. Protect it with at least one of these:
- the load balancer or proxy in front of it (IP allowlist, VPN, SSO forward-auth), or
- the built-in basic auth: set `BASIC_AUTH_USER` and `BASIC_AUTH_HASH`.
  - Generate the hash with `docker run --rm --entrypoint caddy ghcr.io/ghentcdh/evwrit-crouton:latest hash-password --plaintext '…'`.
  - In `.env.prod`, write every `$` in the hash as `$$`, because docker compose interpolates env files.
  - `/health` stays public.

`compose.prod.yml` binds to `127.0.0.1` by default (`HOST_BIND`). Change that only when the proxy runs on another machine.

## Run on a docker host

```sh
# next to compose.prod.yml:
cp .env.prod.example .env.prod && $EDITOR .env.prod
docker login ghcr.io
TAG=1.0.0 docker compose -f compose.prod.yml up -d          # or TAG=main for the latest main build
```

Variables (in `.env.prod`, or set for compose):

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql://user:pass@host:5432/evwrit?schema=public` |
| `EVWRIT_MEDIA_SECRET` | for papyrus images | Secret for media.evwrit.ugent.be. Used only on the server side. |
| `EVWRIT_PUBLIC_URL` | no | Base URL for the "public page" links. Default: `https://qas.data.evwrit.ugent.be`. |
| `BASIC_AUTH_USER`, `BASIC_AUTH_HASH` | no | Enable basic auth (see above). |
| `ENVIRONMENT` | no | Label shown in `/health.json` and `/config.json`. |
| `RATE_LIMIT_PER_MINUTE` | no | API requests per client IP per minute (default 600; 429 above it). |
| `TRUST_PROXY` | no | Proxy hops in front of the backend, so the rate limit sees client IPs. The image sets `2` (host reverse proxy + in-image Caddy). Use `1` when the image is reached directly, without a reverse proxy. |
| `CORS_ORIGINS` | no | Comma-separated origins allowed to call the API from another origin. Off by default (the frontend uses the same-origin `/api` proxy). |
| `TAG`, `HOST_PORT`, `HOST_BIND` | no (compose) | Image tag (default `latest`), host port (default 8080), bind address (default 127.0.0.1). |

## Health and operations

- `GET /health`: Caddy is up. The image serves it without basic auth and returns version and build SHA. On QAS the host's Caddy puts basic auth in front of the whole site, so there `/health` also needs the login.
- The Docker `HEALTHCHECK` checks both the backend (`/crouton/status.json` on port 3000) and Caddy.
- `docker compose -f compose.prod.yml logs -f`: the Nest and Caddy logs are on stdout. Source maps are enabled for stack traces.
- API docs (Swagger) are at `/api/docs`.

## After a database restore

Run `db/sql/sync-sequences.sql` against the database. Otherwise inserts with a default id fail.

## QAS deployment (gcdhdockqas1)

| | |
|---|---|
| URL | https://qas.evwrit-admin.ghentcdh.be (basic auth, realm `evwrit`, user `evwrit`) |
| DNS | `qas.evwrit-admin.ghentcdh.be` CNAME `gcdhdockqas1.ugent.be.` (Hetzner, zone ghentcdh.be) |
| Caddy | caddy-config `hosts/dockqas1/sites-available/be.ghentcdh.evwrit-admin.qas.caddy` → `127.0.0.1:8195` |
| Service | `/etc/docker/compose/evwrit_admin_qas/` (`compose.yml`, root-only `.env`), systemd `evwrit_admin_qas.service` |
| Image | `ghcr.io/ghentcdh/evwrit-crouton:0.1.0` (host is logged in to ghcr.io as root) |
| Database | `evwrit_qas` on gcdhpsqlqas1 (the shared QAS database: edits are live on QAS) |

Upgrade to a new release:
```
sudo sed -i 's#evwrit-crouton:.*#evwrit-crouton:<version>#' /etc/docker/compose/evwrit_admin_qas/compose.yml
cd /etc/docker/compose/evwrit_admin_qas && sudo docker compose pull
sudo systemctl restart evwrit_admin_qas.service
```

The QAS sequences were synced with `db/sql/sync-sequences.sql` on 2026-11-24 (168 of 180 were behind `max(id)`). Re-run it after any restore of the QAS database.
