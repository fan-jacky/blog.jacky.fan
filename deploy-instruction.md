# Deploy Instruction

This document describes how to deploy the blog and Payload CMS using Docker Compose.

---

## Architecture

| Service    | Description                                  | Default Port |
|------------|----------------------------------------------|--------------|
| `mongodb`  | MongoDB 7 database used by Payload CMS       | (internal; `127.0.0.1:27019` only) |
| `cms`      | Payload CMS admin panel and REST API         | `4101` (debug) |
| `web`      | Astro blog (on-demand pages + cache)         | `4100` (internal) |
| `proxy`    | Single-origin reverse proxy (Caddy)          | `4100`       |

Everything is reached through the proxy on one port:

| URL                                  | Goes to                          |
|--------------------------------------|----------------------------------|
| `http://<host>:4100/`                | Astro blog                       |
| `http://<host>:4100/admin`           | Payload admin panel              |
| `http://<host>:4100/api/*`           | Payload REST API, media, auth    |
| `http://<host>:4100/_next/*`         | Admin (Next.js) assets           |
| `http://<host>:4100/preview/*`       | CMS preview handshake            |
| `http://<host>:4100/blog-api/*`      | Blog endpoints (preview, data)   |

---

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) ≥ 24
- [Docker Compose](https://docs.docker.com/compose/) ≥ 2 (included in Docker Desktop)
- A server or VM with at least 1 GB RAM

---

## 1. Clone the repository

```bash
git clone https://github.com/fan-jacky/blog.jacky.fan.git
cd blog.jacky.fan
```

---

## 2. Configure environment variables

### Blog (`web` service)

```bash
cp .env.example .env
```

Edit `.env` and fill in:

| Variable          | Description                                                                 |
|-------------------|-----------------------------------------------------------------------------|
| `PREVIEW_SECRET`  | A random string shared with the CMS to authenticate preview requests        |
| `PAYLOAD_URL`     | Internal Docker network URL for the CMS (leave as `http://cms:4201`)        |
| `PUBLIC_PAYLOAD_URL` | Public CMS origin exposed to the browser. **Leave empty** (recommended): the site is single-origin and browser calls to `/admin`, `/api`, `/_next` and `/preview` are routed to the CMS by the bundled proxy. Set it only if the CMS is served from a different public origin. |
| `PAYLOAD_API_KEY` | API key generated from a CMS user (see step 4)                              |
| `PUBLIC_GTAG_ID`  | (Optional) Google Analytics measurement ID                                  |
| `HOST_PORT_PROXY` | Host port published by the Caddy proxy (default `4100`; production rpi5-1 uses `4200`) |
| `HOST_PORT_CMS`   | Loopback-only (`127.0.0.1`) host port for direct CMS debugging, not the admin entry point (default `4101`; production uses `4201`) |
| `HOST_PORT_MONGO` | Loopback-only (`127.0.0.1`) MongoDB debug/backup port, not network-reachable; backups use `docker exec` (default and production value `27019`) |
| `IMAGE_TAG`      | Docker Compose tag for the prebuilt `web` and `cms` images (default `latest`; pin `sha-<commit>` in production; requires the GHCR setup in step 3) |

These are **HOST ports only** and must not be named `PORT`, which is the
in-container listen port. After changing them, run `docker compose up -d` to
recreate the affected containers. On rpi5-1, set the three values to
`4200`/`4201`/`27019`; the cloudflared tunnel routes `blog.jacky.fan` to
`localhost:4200`. The CMS port is loopback-only for debugging. MongoDB is also
bound to `127.0.0.1` only, and backups use `docker exec`. The separate
`cms-blog.jacky.fan` hostname is being retired.

### CMS (`cms` service)

```bash
cp cms/.env.example cms/.env
```

Edit `cms/.env` and fill in:

| Variable                    | Description                                                         |
|-----------------------------|---------------------------------------------------------------------|
| `PAYLOAD_SECRET`            | A long random string used to sign JWTs — keep this secret          |
| `PREVIEW_SECRET`            | Must match `PREVIEW_SECRET` in the blog `.env`                     |
| `PAYLOAD_PUBLIC_SERVER_URL` | Public origin of the CMS, e.g. `https://blog.example.com`. With the single-origin proxy this is the same URL as the blog; leave blank to use the request origin. |
| `PAYLOAD_PUBLIC_SITE_URL`   | Public origin of the blog, e.g. `https://blog.example.com`. `docker compose` reads it from the **root** `.env` (default `http://localhost:4100`) for the CMS container. |
| `PAYLOAD_PUBLIC_SITE_URLS`  | Additional CORS/CSRF origins, comma-separated (optional)           |

Generate strong secrets with:

```bash
openssl rand -base64 32
```

---

## 3. Build and start all services

**Status:** The prebuilt-image path is now the **primary** deployment flow. Both
required pieces are in the repository: `.github/workflows/docker-publish.yml`
publishes the images, and the `image:` lines for `web` and `cms` in
`docker-compose.yml` select them. The local build remains a working fallback.

### Prebuilt images from GHCR (no build on the server)

After the required workflow and Compose changes are in place, pull and start
without building on the server:

```bash
docker compose pull && docker compose up -d --no-build
```

**Why use prebuilt images?** rpi5-1 is a Raspberry Pi 5 (ARM64) with 7.7 GB RAM
and no swap. Building there takes 15-30 minutes and can run out of memory.
Building in CI instead produces a reproducible artifact that can be deployed to
the Pi without a local build and rolled back immediately by selecting an earlier
image tag.

The required workflow should run on pushes to `dev` and `main`, and support
manual `workflow_dispatch` runs. It should publish both of these images:

- `ghcr.io/fan-jacky/blog.jacky.fan-web`
- `ghcr.io/fan-jacky/blog.jacky.fan-cms`

Each image should be tagged `sha-<7-char commit>` for every build, `dev` when
built from the `dev` branch, and `latest` when built from `main`. The Compose
`image:` entries should use `${IMAGE_TAG:-latest}` so `IMAGE_TAG` in the root
`.env` selects the tag for both images (default `latest`). In production, pin
`IMAGE_TAG` to the desired `sha-<commit>` value so the running artifacts match a
specific commit rather than a moving branch tag.

To roll back, set `IMAGE_TAG` in the root `.env` back to the previous
`sha-<commit>` value, then pull and recreate the services:

```bash
docker compose pull
docker compose up -d --no-build
```

The GitHub repository is public, and both GHCR packages inherit public
visibility — verified by pulling anonymously from rpi5-1, so no login is needed
on the server. If a package is ever switched to private, log in with a personal
access token (PAT) that has the `read:packages` scope, passing the token on
standard input:

```bash
docker login ghcr.io -u fan-jacky --password-stdin
```

As an offline or last-resort fallback, run this on a machine that already has
both images at the selected `IMAGE_TAG`:

```bash
docker save ghcr.io/fan-jacky/blog.jacky.fan-web:"${IMAGE_TAG}" \
  ghcr.io/fan-jacky/blog.jacky.fan-cms:"${IMAGE_TAG}" |
  gzip | ssh rpi5-1 "gunzip | docker load"
```

Then, on rpi5-1, run this from the repository checkout:

```bash
docker compose up -d --no-build
```

The existing frontend build arguments are baked into the `web` image:
`PUBLIC_PAYLOAD_URL` is empty and `PUBLIC_GTAG_ID` is `G-20GL7JD831`. Changing
either value, including a Google Analytics change, requires building and
deploying a new image, not just editing `.env`. The `cms` image bakes a fixed,
non-secret `PAYLOAD_SECRET` placeholder (not a build argument), because
`next build` needs a secret to evaluate `payload.config.ts` but a real secret
passed as a build argument would be recorded in the image history. The real
secret is only ever injected at runtime from `cms/.env`, and it must be ≥32
characters or the container exits at boot.

For reference, the measured local ARM64 images are 778 MB (`web`) and 1.82 GB
(`cms`) as reported by `docker images`; registry download sizes will differ.

Both published images are public, so they must never contain secrets. They do
not: the image `Config.Env` holds only `PATH`, `NODE_VERSION`, `NODE_ENV`,
`PORT` (and `HOST`/`ASTRO_TELEMETRY_DISABLED` on `web`), neither image contains
a `.env` file, and the CMS build-time `PAYLOAD_SECRET` placeholder is passed
inline on build commands rather than through `ARG` or `ENV`. Runtime secrets
(`PREVIEW_SECRET`, `PAYLOAD_API_KEY`, `REVALIDATE_SECRET`, `PAYLOAD_SECRET`,
`DATABASE_URI`) are injected by Compose at run time; the bundles reference them
only by name. Both runner stages upgrade Alpine packages, remove bundled
`npm`/`npx`/`yarn`/`corepack`, drop `devDependencies`, run as non-root
`USER node`, and declare a `HEALTHCHECK`. The `cms` runner stage also deletes
every `*.map` from `.next`, so no server source maps ship in the image.

If upgrading an existing host whose `cms_uploads` volume was created before the
`cms` image switched to `USER node`, fix volume ownership once before starting
the updated container:

```bash
docker compose run --rm -u root cms chown -R node:node /app/uploads
```

### Local build (current path and fallback)

```bash
docker compose up -d --build
```

This will:
1. Build the Payload CMS image and the Astro blog image.
2. Pull the MongoDB and Caddy images.
3. Start all services in the background (including the single-origin `proxy`).

The `web` image build does **not** need a running CMS: pages are rendered on
demand (and cached) by the running container, not at build time. The blog starts
as soon as the CMS API answers (see step 7).

Check that all containers are running:

```bash
docker compose ps
```

View logs:

```bash
# All services
docker compose logs -f

# Single service
docker compose logs -f cms
docker compose logs -f web
```

The `web` logs show the start-up flow:

```
[web] Waiting for CMS at http://cms:4201 (timeout 300s)...
[web] CMS is reachable. Prerendering static pages...
...
[web] Prerender complete. Starting server on 0.0.0.0:4100.
```

---

## 4. Create the first CMS admin user

On first boot, Payload CMS has no users. Visit the admin panel to create the initial admin account:

```
http://<your-server-ip>:4100/admin
```

The admin is reachable on the same origin as the blog, so no separate CMS port
is needed. (The CMS container also still publishes `4101` for direct debugging.)

Follow the on-screen prompts to create a user with the **Admin** role.

---

## 5. Generate an API key for preview mode

The Nuxt blog uses a Payload API key to fetch draft posts during content preview.

1. In the Payload admin, open the user you created in step 4.
2. Scroll to the **API Key** section and click **Generate**.
3. Copy the generated key.
4. Paste it as `PAYLOAD_API_KEY` in the blog's `.env` file.
5. Restart the `web` service:

```bash
docker compose restart web
```

---

## 6. Using the preview feature

When editing a post in Payload CMS:

1. Save a draft version of the post.
2. Click the **Preview** button in the top-right of the editor.
3. A new tab opens the blog at `/cms-preview/<slug>` with a yellow **Preview Mode** banner.
4. Click **Exit Preview** in the banner to leave preview mode.

> The preview URL is valid for 1 hour. After that, re-click Preview in the admin.

---

## 7. Updating the deployment

### Prebuilt-image update (requires the GHCR setup in step 3)

For a deployment using prebuilt images, use this primary flow. `git pull` brings
in Compose, environment-template and documentation changes; the Compose commands
then pull and start the selected images without building them on the server:

```bash
git pull
docker compose pull
docker compose up -d --no-build
```

### Local-build alternative (current until the GHCR setup is added)

Pull the latest code and rebuild:

```bash
git pull
docker compose up -d --build
```

Only changed services are rebuilt. MongoDB data is persisted in the `mongodb_data` volume.

### Refreshing content after publishing

**Publishing is automatic — nothing to restart.** The Astro frontend renders
pages on demand and caches them by tag. When a post is published/edited/deleted,
Payload hooks (`cms/src/hooks/revalidateSite.ts`) call
`POST /blog-api/revalidate` on the blog — the secret travels in the
`x-revalidate-secret` header, never the URL — which purges the affected tags
(`posts`, `post:<slug>`, `site-settings`, `about`, `media`). The next visitor
request re-renders that page from the live CMS. Draft autosaves are ignored, so
typing in the editor does not invalidate the cache.

Requirements:

- `REVALIDATE_SECRET` must match in the blog (root `.env`) and the CMS
  (`cms/.env` or the compose environment). When empty, the hooks fall back to
  `PREVIEW_SECRET`.
- The CMS reaches the blog through `SITE_INTERNAL_URL`, set to
  `http://web:4100` by `docker-compose.yml`. A change only triggers a purge if
  the request succeeds; failures are logged as `[revalidate] …` in the CMS
  container logs.

Cached pages are served stale for up to 5 minutes (`maxAge`) plus 1 hour
(`swr`) if a purge webhook is ever missed — that is only a safety net, not the
normal update path. Responses carry `x-astro-cache: HIT|MISS`, which makes it
easy to confirm a purge worked. The live preview page (`/cms-preview/*`) and the
`/blog-api/*` endpoints are never cached.

---

## 8. Stopping and removing services

Stop services (data is preserved):

```bash
docker compose down
```

Stop services and remove all volumes (⚠️ **deletes all data**):

```bash
docker compose down -v
```

---

## 9. Backups

### MongoDB

Export the database:

```bash
docker compose exec mongodb mongodump --db blog-cms --archive \
  | gzip > backup-$(date +%Y%m%d).gz
```

Restore:

```bash
gunzip -c backup-YYYYMMDD.gz \
  | docker compose exec -T mongodb mongorestore --archive
```

### Uploaded media

The `cms_uploads` Docker volume contains images uploaded through the CMS. Back it up with:

```bash
# Get the full volume name (Docker Compose prefixes with the project name)
VOLUME=$(docker compose config --format json | python3 -c "import sys,json; print(json.load(sys.stdin)['volumes']['cms_uploads']['name'])" 2>/dev/null \
  || docker volume ls --filter name=cms_uploads -q | head -1)

docker run --rm \
  -v "${VOLUME}":/data \
  -v "$(pwd)":/backup \
  alpine tar czf /backup/uploads-$(date +%Y%m%d).tar.gz /data
```

---

## 10. Single origin, HTTPS and ports

The stack ships with a Caddy reverse proxy (`proxy` service, `Caddyfile`) so the
blog and the CMS admin share **one origin**:

- `/admin`, `/_next/*`, `/api/*` and `/preview/*` → the CMS (`cms:4201`)
- everything else → the Astro blog (`web:4100`)

Security headers are terminated by Caddy in the `Caddyfile`: HSTS, `nosniff`,
frame and `Referrer-Policy`, `Permissions-Policy`, a baseline CSP, SVG
sandboxing, and the `/api/*` request-body cap all live there, not in the apps.

Container ports are fixed, while host ports are configured in the root `.env`:
`HOST_PORT_PROXY` (default `4100`), `HOST_PORT_CMS` (default `4101`) and
`HOST_PORT_MONGO` (default `27019`). The defaults match native development.
Production on rpi5-1 uses `4200`/`4201`/`27019`, with cloudflared targeting
`localhost:4200` for `blog.jacky.fan`. The blog and `/admin` share this **one
origin and host port** (`HOST_PORT_PROXY`) through the Caddy proxy. `web` is
internal-only; `cms` publishes `"127.0.0.1:${HOST_PORT_CMS:-4101}:4201"`, so
`HOST_PORT_CMS` is loopback-only (`127.0.0.1`) for direct debugging and is not
the admin entry point. `mongodb` publishes
`"127.0.0.1:${HOST_PORT_MONGO:-27019}:27017"` on loopback only; backups use
`docker exec`, so nothing outside the host needs database access. The separate
`cms-blog.jacky.fan` hostname is being retired. On rpi5-1, debug the CMS with
`ssh -L 4201:127.0.0.1:4201 rpi5-1`.

The bundled proxy serves plain HTTP. To add TLS, put your own Nginx/Caddy in
front of the configured proxy host port (`4100` by default, `4200` on rpi5-1;
recommended, keeps the stack unchanged), or replace the proxy service with a
config that terminates TLS. Either way, set in `cms/.env`:

```bash
PAYLOAD_PUBLIC_SERVER_URL=https://blog.example.com   # public origin of the CMS
PAYLOAD_PUBLIC_SITE_URL=https://blog.example.com     # public origin of the blog
```

With a single origin both values are the same URL, so admin links, media URLs
and preview redirects all stay within the proxied host.
