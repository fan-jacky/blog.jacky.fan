# blog.jacky.fan — Local Development

## Documentation contract (read before changing code)

[`SPEC.md`](./SPEC.md) is the source of truth for system behavior: architecture,
content model, routes, API contracts, cache tags, preview flow, env vars,
invariants, and the change guide.

**Every code change that alters behavior or contracts must update `SPEC.md` in
the same change/commit.** This is not optional cleanup:

- Add/remove/rename a route, endpoint, collection, global, block, field, env var,
  cache tag, port, or proxied path → update the matching SPEC section.
- Change rendering, caching/revalidation, preview, auth, or deployment behavior
  → update that section and any affected invariant.
- Move files or rename concepts → update the repository layout and change guide.
- Behavior-preserving refactors (formatting, renames with no contract change) do
  not need a SPEC edit unless they make the SPEC inaccurate.

If code and SPEC disagree, the code wins — fix SPEC immediately in the same
change. Do not add TODOs or aspirational behavior to SPEC; describe what the
system actually does.

## Architecture

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   MongoDB    │     │  Payload CMS │     │  Astro Blog  │
│   :27019     │◄────│   :4101      │◄────│   :4100      │
│   (Docker)   │     │   (native)   │     │   (native)   │
└──────────────┘     └──────────────┘     └──────────────┘
```

Three services, two of which run natively for fast iteration.

## Quick Start

```bash
# 1. Start MongoDB (Docker)
docker compose up -d mongodb

# 2. Start CMS (native, port 4101)
cd cms && NODE_OPTIONS='--no-deprecation' npx next dev --webpack -p 4101

# 3. Start Astro blog (native, port 4100)
pnpm run dev        # = bash ./scripts/dev.sh (starts Mongo + CMS + web)
# or, if Mongo/CMS are already running: pnpm --dir web dev
```

Then visit **http://localhost:4100** — the blog and the CMS admin share that
origin (`http://localhost:4100/admin`) because `astro dev` proxies the CMS paths
to `http://localhost:4101` (see `vite.server.proxy` in `web/astro.config.mjs`).

## Stop Everything

```bash
kill $(lsof -ti :4100)   # Astro blog
kill $(lsof -ti :4101)   # CMS
docker compose down      # MongoDB
```

## Port Map

Container ports are fixed. HOST ports come from `HOST_PORT_PROXY`,
`HOST_PORT_CMS` and `HOST_PORT_MONGO` in the root `.env`, defaulting to
**4100 / 4101 / 27019** so local development keeps working unchanged.
Production on rpi5-1 sets **4200 / 4201 / 27019**. The cloudflared tunnel
targets `localhost:4200` (`blog.jacky.fan`), and the public site and `/admin`
share that **one host port** (`HOST_PORT_PROXY`) via the Caddy proxy.
`HOST_PORT_CMS` is bound to `127.0.0.1` for debugging only and is no longer the
admin entry point; `cms-blog.jacky.fan` is being retired:

| Service     | Dev (host) | Production (host) | Container |
|-------------|-----------|-------------------|-----------|
| Blog        | 4100      | 4200 (Caddy, rpi5-1; blog + /admin) | web 4100  |
| CMS admin   | 4101 (direct/debug) | 4201 (127.0.0.1, debug only) | cms 4201 |
| MongoDB     | 27019 (127.0.0.1, loopback-only) | 27019 (rpi5-1; 127.0.0.1, loopback-only) | 27017     |

With the defaults, `http://localhost:4100` and
`http://localhost:4100/admin` continue to work in local development.

## Single origin (admin on the blog's port)

Both setups serve the CMS admin from the blog's origin, so `/admin` never needs
another public port:

| Path | Routed to |
|------|-----------|
| `/admin`, `/_next/*`, `/api/*`, `/preview/*` | Payload CMS |
| everything else (incl. `/blog-api/*`, `/cms-preview/*`) | Astro blog |

- **Dev**: Vite proxy in `web/astro.config.mjs` → `http://localhost:4101`.
- **Production**: the `proxy` service (Caddy, `Caddyfile`) → `cms:4201` / `web:4100`,
  published on host `4100` by default (`4200` on rpi5-1). The public site and
  `/admin` share this one `HOST_PORT_PROXY`; the separate
  `cms-blog.jacky.fan` hostname is being retired. The CMS also publishes host
  `4101` by default (`4201` on rpi5-1) on `127.0.0.1` for direct debugging only,
  not as the admin entry point.
- Astro's own endpoints live under **`/blog-api/*`** (`web/src/pages/blog-api`),
  which keeps `/api/*` free for the CMS. When adding an endpoint, put it there.
- Media URLs stay relative (`PUBLIC_PAYLOAD_URL=` empty) and are served through
  the same `/api` route.
- **Server Actions must trust the proxy origin.** Next.js compares the browser's
  `Origin` host with the `Host`/`x-forwarded-host` of the request and rejects
  mismatches with `Invalid Server Actions request.` (E80) — which is what happens
  when the admin is proxied from `:4100` to `:4101`. `cms/next.config.ts` lists
  the allowed hosts (`experimental.serverActions.allowedOrigins`) and adds
  `CMS_ALLOWED_ORIGINS`, `PAYLOAD_PUBLIC_SITE_URL` and `PAYLOAD_PUBLIC_SITE_URLS`
  to them, so any new public origin/tunnel must be added to one of those.

## .env — Local vs Production

The blog's env lives in **`web/.env`** (copy from `web/.env.example`). The root `.env`
is consumed by `docker-compose.yml` for the production deployment:

```bash
# Local dev (web/.env)
PAYLOAD_URL=http://localhost:4101        # server-side: pages + /blog-api
PUBLIC_PAYLOAD_URL=                      # empty = same-origin, via the proxy

# Production (root .env / docker-compose)
PAYLOAD_URL=http://cms:4201
PUBLIC_PAYLOAD_URL=
```

- `PAYLOAD_URL` — server-side CMS URL (page rendering + server endpoints)
- `PUBLIC_PAYLOAD_URL` — CMS origin exposed to browser JS (live preview island, media URLs). Empty string = proxy mode: browser CMS calls go to same-origin `/api/*` and the Astro server proxies to the internal CMS.
- `REVALIDATE_SECRET` — shared with the CMS hooks that purge the page cache; falls back to `PREVIEW_SECRET` when empty.

`.env` files are gitignored — back up before editing. The `cms/.env` (CMS config) is pre-configured for local dev and shouldn't need changes.

## CMS Admin

Access the admin panel at **http://localhost:4100/admin** (same origin as the
blog; the admin is proxied to the CMS on 4101). `http://localhost:4101/admin`
still works for direct CMS debugging.

Credentials (if the user already exists): `admin@blog.local` / `Admin123!`.

If no admin user exists yet, open `http://localhost:4100/admin` and use Payload's
first-user form. There is no seed script in this repo.

## Rendering, Caching & Revalidation

The Astro frontend runs with `output: 'server'`: pages render on demand from the
live CMS and are cached in process memory by tag (see `web/src/lib/cache.ts` and
the `Astro.cache.set` call in each page). Consequences:

- **Publishing needs no rebuild or restart.** Payload hooks
  (`cms/src/hooks/revalidateSite.ts`) call `POST /blog-api/revalidate` after a
  published post, a media item, or a global changes. The endpoint purges the
  affected tags, so the next request re-renders from the CMS. Draft autosaves
  are ignored, so typing in the admin does not thrash the cache.
- **`pnpm --dir web build` needs no CMS.** Pages are not executed at build time;
  the `web` Docker image builds the site in the Dockerfile, so
  `docker compose build` needs nothing else running.
- The cache is per-process and starts empty after a restart/rebuild — the first
  request per page re-fetches from the CMS. `maxAge` (5 min) is only a safety
  net; saves purge immediately. Responses report `x-astro-cache: HIT|MISS`.
- `/cms-preview/*` opts out of caching; `/blog-api/*` endpoints are uncached.
- `REVALIDATE_SECRET` authenticates the purge webhook (falls back to
  `PREVIEW_SECRET`). The CMS reaches the blog via `SITE_INTERNAL_URL`
  (`http://web:4100` in Docker, `http://localhost:4100` in dev).

## Tech Stack

- **Framework**: Astro 7 (server output + in-memory route cache, `@astrojs/node` standalone adapter)
- **Live preview**: Vue island (`@payloadcms/live-preview-vue`) — the only client-side Vue
- **CSS**: SCSS partials (`@use`), Tailwind, daisyUI
- **CMS**: Payload CMS 3.x (Slate rich text, MongoDB)
- **Smooth scroll**: locomotive-scroll v5 (Lenis)
- **Package manager**: pnpm

## Common Commands

```bash
pnpm --dir web check    # Type checking (astro check)
pnpm --dir web build    # Production build (no CMS needed)
pnpm --dir web preview  # Serve the built output on :4100
pnpm --dir web dev      # Dev server on :4100
docker compose pull && docker compose up -d --no-build  # Deploy GHCR images selected by IMAGE_TAG (default latest)
```
