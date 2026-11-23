# Deploying the EVWRIT crouton admin

The admin ships as **one Docker image**, `evwrit-crouton`:

| Inside the container | Port | Notes |
|---|---|---|
| Caddy | 8080 (exposed) | Serves the Vue build from `/srv` and proxies `/api/*` (with the `/api` prefix stripped) to the backend. Optional basic auth. |
| NestJS backend (crouton-api) | 3000 (internal) | Runs from source with `tsx`, as in dev, because crouton loads each resource's `hooks.ts` / `repository.ts` at runtime. |

PostgreSQL is **not** part of the image. Point `DATABASE_URL` at a database that holds the EVWRIT schema. The app runs no migrations.

Files: `Dockerfile`, `docker/Caddyfile`, `docker/entrypoint.sh`, `compose.prod.yml`, `.env.prod.example`.

## Security: there is no login

Anyone who can reach the app can create, edit and delete EVWRIT records. Protect it with at least one of these:
- the load balancer or proxy in front of it (IP allowlist, VPN, SSO forward-auth), or
- the built-in basic auth: set `BASIC_AUTH_USER` and `BASIC_AUTH_HASH`.
  - Generate the hash with `docker run --rm --entrypoint caddy evwrit-crouton:latest hash-password --plaintext '…'`.
  - In `.env.prod`, write every `$` in the hash as `$$`, because docker compose interpolates env files.
  - `/health` stays public.

`compose.prod.yml` binds to `127.0.0.1` by default (`HOST_BIND`). Change that only when the proxy runs on another machine.

## Build

```sh
docker build -t evwrit-crouton:$(git describe --always) -t evwrit-crouton:latest \
  --build-arg VERSION=$(git describe --always) --build-arg BUILD_SHA=$(git rev-parse HEAD) .
```

The build needs no database. It generates the Prisma client and zod types from `prisma/default/schema.prisma` with `crouton update resources --skip-pull` and builds the frontend with Vite. The image is about 1.1 GB, because the backend runs from source with its full `node_modules`.

## Run on a docker host

Option A: build on the host from a checkout.
```sh
git clone git@github.com:GhentCDH/EVWRIT-Crouton.git && cd EVWRIT-Crouton
cp .env.prod.example .env.prod && $EDITOR .env.prod
docker compose -f compose.prod.yml up -d --build
```

Option B: copy an image you built locally.
```sh
docker save evwrit-crouton:latest | gzip | ssh <host> 'gunzip | docker load'
# on the host, next to compose.prod.yml and .env.prod:
docker compose -f compose.prod.yml up -d --no-build
```

Variables (in `.env.prod`, or set for compose):

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql://user:pass@host:5432/evwrit?schema=public` |
| `EVWRIT_MEDIA_SECRET` | for papyrus images | Secret for media.evwrit.ugent.be. Used only on the server side. |
| `EVWRIT_PUBLIC_URL` | no | Base URL for the "public page" links. Default: `https://qas.data.evwrit.ugent.be`. |
| `BASIC_AUTH_USER`, `BASIC_AUTH_HASH` | no | Enable basic auth (see above). |
| `ENVIRONMENT` | no | Label shown in `/health.json` and `/config.json`. |
| `HOST_PORT`, `HOST_BIND`, `TAG` | no (compose) | Host port (default 8080), bind address (default 127.0.0.1) and image tag. |

## Health and operations

- `GET /health`: Caddy is up. It is public and returns version and build SHA.
- The Docker `HEALTHCHECK` checks both the backend (`/crouton/status.json` on port 3000) and Caddy.
- `docker compose -f compose.prod.yml logs -f`: the Nest and Caddy logs are on stdout.
- If either process inside the container exits, the container stops and `restart: unless-stopped` restarts it.
- API docs (Swagger) are at `/api/docs`.

## After a database restore

Run `db/sql/sync-sequences.sql` against the database. Otherwise inserts with a default id fail.
