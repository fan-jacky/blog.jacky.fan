# blog.jacky.fan — Local Development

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
pnpm run dev        # = pnpm --dir web dev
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

Host-facing ports are identical in dev and production (run one at a time):

| Service     | Dev (host) | Production (host) | Container |
|-------------|-----------|-------------------|-----------|
| Blog        | 4100      | 4100 (Caddy)      | web 4100  |
| CMS admin   | 4101      | 4101 (direct/debug) | cms 4201 |
| MongoDB     | 27019     | 27028 (rpi5-1)    | 27017     |

The app is always on **4100**, so `http://localhost:4100` and
`http://localhost:4100/admin` work the same in both modes.

## Single origin (admin on the blog's port)

Both setups serve the CMS admin from the blog's origin, so `/admin` never needs
another port:

| Path | Routed to |
|------|-----------|
| `/admin`, `/_next/*`, `/api/*`, `/preview/*` | Payload CMS |
| everything else (incl. `/blog-api/*`, `/cms-preview/*`) | Astro blog |

- **Dev**: Vite proxy in `web/astro.config.mjs` → `http://localhost:4101`.
- **Production**: the `proxy` service (Caddy, `Caddyfile`) → `cms:4201` / `web:4100`,
  published on host `4100` (same as dev). The CMS also publishes host `4101` for
  direct debugging.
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
PAYLOAD_URL=http://localhost:4101        # server-side: prerender + /blog-api
PUBLIC_PAYLOAD_URL=                      # empty = same-origin, via the proxy

# Production (root .env / docker-compose)
PAYLOAD_URL=http://cms:4201
PUBLIC_PAYLOAD_URL=
```

- `PAYLOAD_URL` — server-side CMS URL (start-up prerender + server endpoints)
- `PUBLIC_PAYLOAD_URL` — CMS origin exposed to browser JS (live preview island, media URLs). Empty string = proxy mode: browser CMS calls go to same-origin `/api/*` and the Astro server proxies to the internal CMS.

`.env` files are gitignored — back up before editing. The `cms/.env` (CMS config) is pre-configured for local dev and shouldn't need changes.

## CMS Admin

Access the admin panel at **http://localhost:4100/admin** (same origin as the
blog; the admin is proxied to the CMS on 4101). `http://localhost:4101/admin`
still works for direct CMS debugging.

Credentials: `admin@blog.local` / `Admin123!`.

If no admin user exists, create one:
```bash
cd cms && npx tsx src/scripts/create-admin.ts
```

## Static Output & Rebuilds

The Astro frontend prerenders **all public pages to static HTML** (`web/dist`).
Live preview (`/cms-preview/[slug]`) and the `/blog-api/*` endpoints are the only
server-rendered routes. Consequences:

- **Locally**, `pnpm --dir web build` prerenders immediately and needs the CMS
  reachable (`localhost:4101`). An unreachable CMS **fails the build**
  (`Could not reach CMS at …`) rather than prerendering an empty site.
- **In Docker**, the prerender runs when the `web` container starts, not during
  `docker compose build` (`web/docker-entrypoint.sh`). So `docker compose build`
  never needs a CMS, and it can run on a machine with nothing else up.
- Publishing a post requires **restarting** the `web` container, which re-runs the
  prerender against the live CMS (webhook or cron on rpi5-1:
  `docker compose restart web`). No image rebuild is needed for content changes.
- At start, the entrypoint waits up to `CMS_WAIT_SECONDS` (default 300) for
  `${PAYLOAD_URL}/api/globals/site_settings`, then runs `astro build`. If the CMS
  stays unreachable it exits non-zero and the restart policy retries, rather than
  serving an empty site.

## Tech Stack

- **Framework**: Astro 5 (static output, `@astrojs/node` standalone adapter)
- **Live preview**: Vue island (`@payloadcms/live-preview-vue`) — the only client-side Vue
- **CSS**: SCSS partials (`@use`), Tailwind, daisyUI
- **CMS**: Payload CMS 3.x (Slate rich text, MongoDB)
- **Smooth scroll**: locomotive-scroll v5 (Lenis)
- **Package manager**: pnpm

## Common Commands

```bash
pnpm --dir web check    # Type checking (astro check)
pnpm --dir web build    # Production build (prerenders static HTML; needs CMS up)
pnpm --dir web dev      # Dev server on :4100
```
