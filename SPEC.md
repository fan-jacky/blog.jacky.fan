# blog.jacky.fan — System Specification

This document is the source of truth for **what the system does and how its
pieces fit together**. It is intentionally behavior-focused: use it before
changing a route, content block, cache tag, env var, or deployment path.

- Local development workflow lives in [`AGENTS.md`](./AGENTS.md).
- Deployment walkthrough lives in [`deploy-instruction.md`](./deploy-instruction.md).
- If this file and the code disagree, the code is the truth — then update this
  file in the same change.

---

## 1. Purpose

A personal blog for Jacky FAN:

- Public Astro site: home, article archive, article detail, about, HTML sitemap, RSS, XML sitemap, `robots.txt`.
- Payload CMS admin for posts, media, users, and site-wide copy.
- Draft/live preview from the CMS into the public site.
- Publish-time cache invalidation, so content changes appear without a rebuild
  or restart.
- One origin in both development and production: the blog and `/admin` share
  port `4100`.

---

## 2. Architecture

```
Browser
  │
  ▼
:4100  Astro blog (dev: Vite proxy | prod: Caddy proxy)
  ├── /admin, /_next/*, /api/*, /preview/*  ──▶ Payload CMS
  └── everything else                       ──▶ Astro pages / /blog-api
                                                    │
                                                    ▼
                                              MongoDB
```

| Service | Dev | Production | Notes |
|---------|-----|------------|-------|
| Blog (Astro) | host `4100`, native | `web:4100` behind Caddy | `output: 'server'` |
| CMS (Payload/Next) | host `4101`, native | `cms:4201`, host `4101` for debug | admin proxied as `/admin` |
| MongoDB | host `27019` → container `27017` | same compose service | db `blog-cms` |
| Proxy (Caddy) | Vite proxy in `web/astro.config.mjs` | `proxy` service, host `4100` → `:80` | single origin |

### Routing split (same in dev and prod)

| Path | Destination |
|------|-------------|
| `/admin`, `/admin/*` | Payload admin |
| `/_next/*` | Next.js assets for the admin |
| `/api/*` | Payload REST API, media files, auth |
| `/preview/*` | CMS preview handshake (`cms/src/app/preview/[slug]/route.ts`) |
| `/__nextjs*` | Next.js dev diagnostics (dev proxy only) |
| everything else | Astro blog, including `/blog-api/*` and `/cms-preview/*` |

Astro owns `/blog-api/*` specifically so `/api/*` can belong to the CMS.
New frontend endpoints **must** go under `web/src/pages/blog-api/`.

---

## 3. Repository layout

```
.
├── AGENTS.md                  # local dev workflow + agent rules
├── SPEC.md                    # this file
├── openspec/                  # OpenSpec config, baseline specs, and changes
├── deploy-instruction.md      # Docker deployment guide
├── Caddyfile                  # production single-origin routing
├── docker-compose.yml         # mongodb + cms + web + proxy
├── scripts/dev.sh             # one-command local stack
├── cms/                       # Payload CMS 3 (Next.js 16)
│   └── src/
│       ├── payload.config.ts  # collections, globals, editor, DB
│       ├── collections/       # Posts, Media, Users
│       ├── globals/           # About, SiteSettings
│       ├── blocks/            # content block schemas
│       ├── fields/CKEditor/   # custom CKEditor 5 field
│       ├── hooks/             # cache revalidation hooks
│       ├── lib/previewToken.ts # signed preview-token helpers
│       ├── editor/slate/      # custom Slate code-block element (unused, see §12)
│       └── app/               # Payload admin/API + /preview handshake
└── web/                       # Astro 7 frontend
    └── src/
        ├── pages/             # routes + /blog-api endpoints
        ├── components/        # server-rendered Astro components
        ├── islands/preview/   # Vue live-preview island
        ├── layouts/Base.astro # document shell, theme, fonts, smooth scroll
        ├── lib/               # CMS client, cache tags, content helpers, preview tokens
        ├── types/             # CMS + Slate types
        └── styles/            # SCSS partials + design tokens
```

Both `web/` and `cms/` are independent pnpm projects. The root `package.json`
only orchestrates (`dev` runs `scripts/dev.sh`, `serve` runs Docker Compose).

---

## 4. Content model (CMS)

### 4.1 Collections

#### `posts` — `cms/src/collections/Posts.ts`

| Field | Type | Rules |
|-------|------|-------|
| `title` | text | required |
| `slug` | text | required, unique, URL identifier |
| `status` | select | `draft` \| `published`, default `draft`, required |
| `publishedDate` | date | day + time picker |
| `author` | text | display name |
| `description` | textarea | excerpt on listings |
| `tags` | text | comma-separated (e.g. `Nuxt, TypeScript`) |
| `content` | blocks | required; see §4.2 |
| `featuredImage` | upload → `media` | optional |

Behavior:

- Drafts use Payload versions with **autosave** enabled.
- Access: published posts are public; drafts require an authenticated user.
  Anonymous reads are filtered to `status: 'published'`, and an anonymous
  `?draft=true` query (which reads the versions collection) is denied outright —
  `read` returns `false` for it. Draft reads therefore need an authenticated
  identity: `PAYLOAD_API_KEY` when configured, otherwise the admin's
  `payload-token` session forwarded by the web server (see §8).
  create/update/delete/admin require an authenticated user (no role check — any
  CMS user can manage posts).
- `afterChange` / `afterDelete` purge the blog cache (§7).
- `content` runs `normalizeContentBlocks` on `afterRead` and `beforeValidate`:
  a legacy Slate array (nodes with `children`/`text`/`type` but no `blockType`)
  is wrapped as a single `richText` block. This keeps old documents renderable.

#### `media` — `cms/src/collections/Media.ts`

- Upload collection, `folders: true`, files in `cms/uploads`
  (`cms_uploads` volume in Docker).
- Allowed MIME: `image/png`, `image/jpeg`, `image/webp`, `image/avif`,
  `image/gif`, `image/svg+xml`, `video/webm`. Payload validates uploaded SVG
  XML to reject active content on upload, and both `modifyResponseHeaders` in
  `cms/src/collections/Media.ts` and `Caddyfile` serve SVG responses with
  `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'`
  and `X-Content-Type-Options: nosniff`.
- Generated sizes: `thumbnail` 400×300, `card` 768×576 (center crop).
- `alt` text field.
- Public read; authenticated writes.
- Saves/deletes purge `posts`, `about`, `site-settings`, `media`.

#### `users` — `cms/src/collections/Users.ts`

- Payload auth with API keys enabled (`useAPIKey: true`).
- Cookie settings: `sameSite: 'Lax'`, `secure: false`.
- Fields: `name` (display name), `role` (`admin` \| `editor`, default `editor`).
- The role is currently informational; access checks only test authentication.

### 4.2 Content blocks

`content` accepts these blocks, in any order:

| Block slug | CMS fields | Rendering |
|------------|------------|-----------|
| `richText` | `body` (Slate rich text) | `SlateRenderer.astro` |
| `ckRichText` | `body` (HTML textarea + CKEditor 5) | Sanitized HTML (`ContentBlocksRenderer.astro`) |
| `codeBlock` | `language`, `showLineNumbers` (default true), `code` | `PayloadCodeBlock.astro` (highlight.js) |
| `twoColumnImage` | `leftImage*`, `leftCaption`, `rightImage`, `rightCaption` | `TwoColumnImage.astro` |

Notes:

- `ckRichText` stores **HTML**, not Slate. It is sanitized at render time with
  DOMPurify via the shared `web/src/lib/ckHtml.ts` helper (used by both
  `ContentBlocksRenderer.astro` and the Vue preview renderer), which also wraps
  tables in a keyboard-focusable `.article-prose__table-scroll` region and
  assigns deterministic deduplicated heading IDs to `h1`–`h6` elements after
  sanitization (keeping `id` excluded from `ALLOWED_ATTR`). Any new allowed
  tag/attribute must be added there.
- `codeBlock` uses `highlight.js/lib/common`; unknown/empty languages fall back
  to auto-detection. Line numbers are enabled unless the field is explicitly
  `false`.
- `twoColumnImage` supports images and `video/webm` (rendered as muted,
  autoplaying, looping `<video>`). With no right image the left spans full width.
- `richText` and `ckRichText` headings share one ordered, deduplicated ID sequence
  (`createHeadingId` in `web/src/lib/ckHtml.ts`) used by the rendered Table of Contents.

### 4.3 Globals

| Global | Slug | Fields |
|--------|------|--------|
| About Page | `about` | `body` (Slate rich text, required) |
| Site Settings | `site_settings` | `navLinks[]`, `footerCopyright`, `footerLinks[]`, `homeAbout { title, body, linkText, linkUrl }`, `rssPopover { title, description, feedUrl, readerLinks[], footerText, learnMoreLabel, learnMoreUrl }` |

Links use `linkType` (`internal` \| `external`) plus `internalPath` or
`externalUrl`. Nav and footer have hard-coded fallbacks in the Astro components
when the CMS returns no links.

### 4.4 Editor and admin

- Slate editor elements enabled: blockquote, h1–h6, indent, li, link, ol,
  relationship, textAlign, ul, upload.
- Admin title suffix: `— Blog CMS`.
- Upload limit: 10 MB.
- CORS and CSRF origins come from `PAYLOAD_PUBLIC_SITE_URL`,
  `PAYLOAD_PUBLIC_SITE_URLS`, and `PAYLOAD_PUBLIC_SERVER_URL` (comma-separated,
  deduplicated), plus `http://localhost:4100` / `http://localhost:4101` in
  development.
- `csrf` uses the same trusted-origin list as `cors` (no longer empty), so
  Payload's cookie-auth origin check is enforced against third-party pages.
- GraphQL is **disabled** (`graphQL.disable`): the site is REST-only, and the
  GraphQL surface would expose an unauthenticated `draft` argument that bypasses
  the REST draft guard (`POST /api/graphql` returns 404).
- Next.js `serverActions.allowedOrigins` always includes `localhost:4100`,
  `127.0.0.1:4100`, `[::1]:4100`, plus `CMS_ALLOWED_ORIGINS`,
  `PAYLOAD_PUBLIC_SITE_URL`, and `PAYLOAD_PUBLIC_SITE_URLS`. A new public
  origin/tunnel must be added to one of those or admin saves fail with
  `Invalid Server Actions request.` (E80).
- Payload types are generated to `cms/src/payload-types.ts` (gitignored).
  Regenerate with `pnpm --dir cms generate:types` after changing schemas.

---

## 5. Frontend (Astro)

### 5.1 Rendering model

`web/astro.config.mjs`:

- `output: 'server'` with `@astrojs/node` standalone adapter.
- `cache.provider = memoryCache({ max: 200 })`.
- `site: 'https://blog.jacky.fan'`, port `4100`.
- `compressHTML: true`.
- Vue integration for the live-preview island only.
- Vite dev proxy for `/admin`, `/_next` (WebSocket), `/api`, `/preview`,
  `/__nextjs` → `http://localhost:4101`.

Pages are rendered on demand from the live CMS. They are **not** prerendered at
build time, so `pnpm --dir web build` does not need a running CMS.

### 5.2 Routes

| Route | File | Behavior | Cache tags |
|-------|------|----------|------------|
| `/` | `pages/index.astro` | Featured post (newest) + up to 6 distinct subsequent posts (`posts.slice(1, 7)`) + `homeAbout` | `posts`, `site-settings` |
| `/articles` | `pages/articles/index.astro` | Full published archive (`all: true`); client-side search, topic chips/tag filter, sort, reset synced with URL query params | `posts`, `site-settings` |
| `/articles/<slug>` | `pages/articles/[...slug].astro` | Post, rendered TOC (`richText` + `ckRichText`), clickable tag pills, author card, related posts, prev/next | `posts`, `site-settings`, `post:<slug>` |
| `/about` | `pages/about.astro` | `about.body` through `SlateRenderer` | `about`, `site-settings` |
| `/sitemap` | `pages/sitemap.astro` | Editorial HTML sitemap: core pages list, topics with counts, published articles grouped by year, Follow via RSS callout | `posts`, `site-settings` |
| `/rss.xml` | `pages/rss.xml.ts` | Hand-built RSS 2.0, latest published posts | `posts`, `site-settings` |
| `/sitemap.xml` | `pages/sitemap.xml.ts` | Indexable HTML routes (`/`, `/articles`, `/about`, `/sitemap`) + published article URLs | `posts`, `site-settings` |
| `/robots.txt` | `public/robots.txt` | Static crawler policy disallowing admin/internal routes and advertising `https://blog.jacky.fan/sitemap.xml` | static asset |
| `/cms-preview/<slug>` | `pages/cms-preview/[slug].astro` | Draft/live preview, Vue island, `noindex,nofollow` | never cached |
| `/404` | `pages/404.astro` | Not-found shell | n/a |

Article page details:

- One CMS request (`depth: 1`, published only, `-publishedDate`) provides the
  current post, neighbours, and related posts.
- Related posts are ranked by shared tags (case-insensitive), top 3.
- `prev` = older post, `next` = newer post in the sorted list.
- Unknown/unpublished slug returns HTTP 404 **without caching**, so a
  re-published post appears immediately.

RSS and sitemap deliberately fall back to an empty post list if the CMS is
unreachable (the page still returns a valid document).

### 5.3 Rendering components

| Component | Responsibility |
|-----------|----------------|
| `layouts/Base.astro` | `<head>`, OG/Twitter image, `<link rel="alternate" type="application/rss+xml">` and `<link rel="sitemap">` auto-discovery tags, fonts, dark-mode bootstrap, theme toggle (`Alt+Shift+D`, `aria-pressed`, cross-tab sync), reduced-motion-gated Lenis/locomotive smooth scroll, per-card reveal observer, broken-image fallback handler, skip link, shared `<RssPopover />`, gtag |
| `shared/RssPopover.astro` | Shared native `popover="auto"` (`#rss-popover`) subscribe panel mounted once in `Base.astro`: CMS-configurable heading, description, feed URL, quick-open reader links (URL-sanitized), and footer learn-more link via `SiteSettings.rssPopover` (with defaults); one-click Copy URL with inline confirmation and `aria-live="polite"` status; smooth top-layer entry/exit transitions (`transition-behavior: allow-discrete`, `@starting-style`, plus `data-closing` fallback) and progressive `@oddbird/popover-polyfill` fallback |
| `shared/NavBar.astro` | CMS nav links, active state, theme toggle, keyboard-accessible mobile dialog overlay (`Escape`, focus trap, focus return) |
| `shared/Footer.astro` | CMS copyright and links via `web/src/lib/footerLinks.ts` (links targeting `/rss.xml` render as `popovertarget="rss-popover"` buttons; links targeting `/sitemap.xml` normalize to `/sitemap`; default fallback includes RSS and `/sitemap`) |
| `article/Document.astro` | Hero (with media fallback), centered `970px` header/meta with clickable tag pills and body column, content blocks, author card (with RSS `popovertarget="rss-popover"` trigger), related posts, and single floating `<TableOfContent />` when headings exist |
| `article/Navigator.astro` | Previous / next article |
| `article/TableOfContent.astro` | Floating TOC pill trigger (showing current section label and `index/total` progress via `web/src/lib/tocScrollSpy.ts`) and native `popover="auto"` panel (`#article-toc-popover`) listing `richText` + `ckRichText` headings with smooth top-layer exit fallback and progressive `@oddbird/popover-polyfill` via `web/src/lib/popover.ts` |
| `content/ContentBlocksRenderer.astro` | Dispatches block types; sanitizes CKEditor HTML |
| `content/SlateRenderer.astro` | Slate → escaped HTML; heading IDs, links, uploads, code, image lightbox |
| `content/PayloadCodeBlock.astro` | highlight.js + line numbers + copy-to-clipboard |
| `content/TwoColumnImage.astro` | Two-up image/WebM figure with captions |
| `shared/PreviewBar.astro` | Shows the preview banner when the `payload-preview=1` cookie exists |

### 5.4 Live-preview island (Vue)

`web/src/islands/preview/` is the only client-side Vue in the site. It mirrors
the Astro components for draft preview:

- `PreviewIsland.vue` uses `@payloadcms/live-preview-vue`'s `useLivePreview`.
- `serverURL` = `document.referrer` origin (the CMS admin iframe) when present,
  otherwise `PUBLIC_PAYLOAD_URL`.
- `requestHandler` POSTs to `/blog-api/payload-live-preview/<endpoint>`; the
  server proxy adds `X-Payload-HTTP-Method-Override: GET`.
- `payloadPost.ts` is an **island-local copy** of the shared helpers because the
  island cannot import Nuxt-style runtime config; keep it in sync when changing
  read-time, tags, TOC, media, or block logic.

Any new content block or rendering rule must be implemented in **both** the
Astro renderer and the preview island. Because `/cms-preview/[slug].astro`
renders inside `Base.astro`, preview components (`Document.vue` author card and
`Footer.vue`) invoke the shared `#rss-popover` natively via
`popovertarget="rss-popover"`, and `Footer.vue` shares `web/src/lib/footerLinks.ts`
with `Footer.astro` to normalize `/rss.xml` and `/sitemap.xml` footer links.

### 5.5 Data layer

`web/src/lib/payload.ts`:

- Base URL resolution: `PAYLOAD_URL` → `PUBLIC_PAYLOAD_URL` → `http://localhost:4101`.
- Optional `PAYLOAD_API_KEY` is sent as `Authorization: users API-Key <key>`
  (needed to read drafts in preview).
- `fetchPayloadPosts(options)` defaults: `depth 0`, `draft false`,
  `sort -publishedDate`, `where[status][equals]=published` unless
  `onlyPublished: false`; `slug` forces `limit: 1`; `all: true` iterates
  Payload pagination (`limit: 100` while `hasNextPage`) so `/articles`,
  `/articles/<slug>`, `/sitemap`, `/rss.xml`, and `/sitemap.xml` never truncate at
  Payload's 10-post default.
- `fetchPayloadPostBySlug`, `fetchPayloadAbout`, `fetchPayloadSiteSettings`.
- An unreachable CMS **throws** rather than returning empty data, so a failed
  render is not cached as an empty page. RSS/sitemap are the only callers that
  catch and degrade gracefully.
- `toPayloadPostSummary` adds `readTime` (word count / 250, minimum 1).

`web/src/lib/payloadPost.ts` contains shared pure helpers:

- Slate text extraction, CKEditor HTML stripping, content-block text extraction.
- Read-time estimation.
- Tag parsing (`comma-separated` → trimmed array, first tag = primary).
- Media URL/alt resolution (relative URLs are kept relative in proxy mode).
- Heading-ID generation (`createHeadingId` re-exported from `web/src/lib/ckHtml.ts`) and TOC extraction across both `richText` and `ckRichText` blocks in document order.
- Date formatting (`Intl.DateTimeFormat`, `en`, long month).

`web/src/lib/popover.ts` and `web/src/lib/tocScrollSpy.ts` provide shared client helpers:

- `popover.ts`: conditional `@oddbird/popover-polyfill` loader (`ensurePopoverPolyfill`), lazy `overlay` + discrete `display` transition probe (`supportsTopLayerExit`), and `data-closing` exit helper (`closePopoverSmoothly`) shared by `RssPopover.astro`, `article/TableOfContent.astro`, and `islands/preview/TableOfContent.vue`.
- `tocScrollSpy.ts`: `IntersectionObserver`-based heading tracker (`observeArticleHeadings`) emitting `{ activeId, activeIndex, activeText, total }` for both Astro and preview TOC popovers.

### 5.6 Styling

- SCSS partials imported in order by `web/src/styles/global.scss` (including `_sitemap.scss` for `/sitemap`, `_rss-popover.scss`, and `_toc-popover.scss` with floating TOC pill trigger, progressive CSS Anchor Positioning via `@supports (position-area: block-end)`, fixed/mobile bottom-sheet fallbacks, and top-layer entry/exit transitions using `transition-behavior: allow-discrete`, `overlay`, `@starting-style`, and reduced-motion guards).
- Design tokens in `_tokens.scss` (`--bg-*`, `--bg-code`, `--border-code`, `--text-*`, `--accent`, radii,
  fonts, easing) with `color-scheme: light` / `dark`; dark theme via `html[data-theme='dark']`
  keeps `.site-section--dark` on an elevated dark surface and prose `<pre>` on `--bg-code`.
- Motion & accessibility: reveal animations opt in via `@media (prefers-reduced-motion: no-preference)`,
  hover transforms disable under `prefers-reduced-motion: reduce`, and `_responsive.scss` cascades
  in strictly descending width order (`900px` → `768px` → `640px` → `520px` → `480px` → `400px`).
- Tailwind + daisyUI (`winter` customized, `night` dark theme) for utility
  classes and a few legacy panels.
- Naming convention is **BEM** (`block__element--modifier`).
- Fonts: self-hosted Noto Sans and JetBrains Mono via `@fontsource/*`.
- Client behavior lives in small inline scripts (theme, filters, copy buttons,
  lightbox); there is no general client-side framework.

---

## 6. HTTP surface (blog API)

All endpoints set `prerender = false` and live under `web/src/pages/blog-api/`.

| Endpoint | Method | Auth | Behavior |
|----------|--------|------|----------|
| `/blog-api/preview?token=&slug=` (or legacy `?secret=`) | GET | `PREVIEW_SECRET` | Verifies the signed grant (or legacy `secret`), validates the slug, sets the `payload-preview` flag + httpOnly signed `payload-preview-auth` grant, redirects to `/cms-preview/<slug>`; 401/400 on bad input |
| `/blog-api/disable-preview` | GET | none | Deletes the preview cookie, redirects to `/` |
| `/blog-api/revalidate` | GET/POST | `REVALIDATE_SECRET` or `PREVIEW_SECRET` (via `x-revalidate-secret` header or `?secret=`) | Invalidates cache tags. POST body `{ "tags": [...] }`; `?tag=` repeatable; no tags = all; tag list capped at 20. 401 on bad secret |
| `/blog-api/payload-posts?limit=` | GET | none | Published post summaries (`depth 1`) |
| `/blog-api/payload-post/<slug>` | GET | signed preview grant for drafts | Full post; 404 when absent; 403 when the grant is valid but the CMS has no authenticated identity (no admin session, no `PAYLOAD_API_KEY`) |
| `/blog-api/payload-about` | GET | none | About global |
| `/blog-api/payload-site-settings` | GET | none | Site settings global |
| `/blog-api/payload-live-preview/<path>` | POST | signed preview grant | Requires a signed preview grant; only forwards `posts/<id>` and `globals/<slug>` to the CMS as a GET (otherwise 403). Returns upstream status/body |

`/blog-api/revalidate` responds with `{ revalidated: false, reason: 'cache-disabled', tags }`
when the cache provider is disabled (e.g. development).

---

## 7. Caching and revalidation

### 7.1 Tags

Defined in `web/src/lib/cache.ts`; the strings must match
`cms/src/hooks/revalidateSite.ts`:

| Tag | Meaning | Purged by |
|-----|---------|-----------|
| `posts` | Anything listing/embedding posts | post save/delete, media change/delete |
| `post:<slug>` | One article page | post save/delete (old + new slug) |
| `site-settings` | Nav/footer/home-about copy | site settings save, media change/delete |
| `about` | `/about` body | about save, media change/delete |
| `media` | Uploaded media metadata | media change/delete |

`PAGE_CACHE` = `maxAge: 300` (5 min), `swr: 3600` (1 h). Saves purge
immediately; these values are only a safety net. Responses expose
`x-astro-cache: HIT|MISS`.

### 7.2 Purge flow

1. CMS hook runs after a post/media/global change.
2. `revalidateTags(tags, logger)` POSTs `SITE_INTERNAL_URL/blog-api/revalidate`
   with `{ tags }` and the secret in the `x-revalidate-secret` header (10 s
   timeout). `SITE_INTERNAL_URL` defaults to `PAYLOAD_PUBLIC_SITE_URL` and then
   `http://localhost:4100`.
3. The Astro endpoint validates the secret and calls
   `context.cache.invalidate({ tags })`.
4. The next request re-renders from the CMS.

Rules that avoid cache thrash:

- Post `afterChange` only purges when the post is or was publicly visible:
  `_status === 'published'` **and** `status === 'published'`.
- Draft autosaves (`?autosave=true`) for non-visible docs are ignored.
- Post `afterDelete` always purges (deleting a draft still removes it).
- A missing secret logs a warning and skips the purge; pages then refresh only
  after `maxAge` expires.

The cache is **per process**. Multiple web replicas would each hold their own
memory cache and each need invalidation; the current deployment runs one.

---

## 8. Preview flow

Two entry points, same handshake:

```
Payload admin
  ├── livePreview.url  → /blog-api/preview?token&slug  (embedded iframe)
  └── Preview button   → /preview/<slug> (CMS Next route) → same handshake
        │
        ▼
/blog-api/preview
  verifies token (or legacy secret), validates slug, sets cookies, 302 → /cms-preview/<slug>
        │
        ▼
/cms-preview/<slug>  (never cached)
  signed grant present → fetch post with draft: true
  renders Vue PreviewIsland (client:only)
        │
        ▼
useLivePreview → POST /blog-api/payload-live-preview/<endpoint>
              → CMS /api/<endpoint> (GET override, allow-listed)
```

- The CMS mints a signed grant `token = v1.<exp>.<slug>.<hmac>` (HMAC-SHA256,
  `exp` = unix seconds). `/blog-api/preview` verifies it (or accepts a legacy
  `secret` and mints a fresh grant), validates the slug, and sets two cookies:
  the non-sensitive `payload-preview` flag (httpOnly off, for the PreviewBar)
  and the httpOnly signed `payload-preview-auth` grant.
- Drafts are only returned when the signed grant is valid; `?draft=true` without
  it is rejected by collection access (HTTP 403).
- Draft reads are authenticated. `PAYLOAD_API_KEY` is used when set; otherwise
  the web server forwards the admin's own `payload-token` cookie plus the
  `Origin`/`Sec-Fetch-Site` headers the CMS's cookie-auth origin check needs
  (only `payload-token` is forwarded, nothing else from the jar). Without either
  identity the CMS answers 403 and `/blog-api/payload-post/<slug>` returns 403.
- `/cms-preview/*` is `noindex,nofollow`.
- `PREVIEW_SECRET` must be identical in `web/.env` and `cms/.env`.

---

## 9. Configuration

### 9.1 Environment variables

| Variable | Used by | Purpose |
|----------|---------|---------|
| `PAYLOAD_URL` | web (server) | Internal CMS URL (`http://localhost:4101` dev, `http://cms:4201` Docker) |
| `PUBLIC_PAYLOAD_URL` | web (browser) | Public CMS origin. **Empty = same-origin** via `/api`; media URLs stay relative |
| `PAYLOAD_API_KEY` | web (server) | CMS API key for draft reads |
| `PREVIEW_SECRET` | web + cms | Authenticates preview handshake |
| `REVALIDATE_SECRET` | web + cms | Authenticates cache purge; falls back to `PREVIEW_SECRET` |
| `PUBLIC_GTAG_ID` | web (build) | Optional Google Analytics |
| `PAYLOAD_SECRET` | cms | JWT signing secret; must be ≥32 chars or the CMS refuses to boot |
| `DATABASE_URI` | cms | MongoDB URI |
| `PAYLOAD_PUBLIC_SERVER_URL` | cms | Public CMS origin |
| `PAYLOAD_PUBLIC_SITE_URL` | cms | Public blog origin; also builds preview URLs and CORS |
| `PAYLOAD_PUBLIC_SITE_URLS` | cms | Extra CORS/CSRF origins (comma-separated) |
| `CMS_ALLOWED_ORIGINS` | cms | Extra Server Actions origins |
| `SITE_INTERNAL_URL` | cms | Where hooks reach the blog (`http://web:4100` in Docker) |
| `PORT` | cms | CMS listen port (`4201` in compose, `4101` native) |
| `HOST_PORT_PROXY` | Docker Compose | Host port published by the Caddy proxy (default `4100`; `4200` on rpi5-1) |
| `HOST_PORT_CMS` | Docker Compose | Loopback-only (`127.0.0.1`) host port for direct CMS debugging, not the admin entry point (default `4101`; `4201` on rpi5-1) |
| `HOST_PORT_MONGO` | Docker Compose | Loopback-only (`127.0.0.1`) host port for MongoDB debugging/backups (default and rpi5-1 value `27019`) |
| `IMAGE_TAG` | Docker Compose | Prebuilt `web` and `cms` image tag (default `latest`; pin `sha-<7-char-commit>` in production) |

Files:

- `web/.env` — local frontend config (copy `web/.env.example`).
- `cms/.env` — CMS config (copy `cms/.env.example`).
- root `.env` — consumed by `docker-compose.yml` in production.

`PUBLIC_*` values are inlined by Astro at **build** time; server-only values are
read at runtime via `process.env`. `.env` files are gitignored.

### 9.2 Docker Compose

| Service | Image/build | Ports | Key config |
|---------|-------------|-------|------------|
| `mongodb` | `mongo:7` | `"127.0.0.1:${HOST_PORT_MONGO:-27019}:27017"` | volume `mongodb_data`, healthcheck |
| `cms` | `ghcr.io/fan-jacky/blog.jacky.fan-cms:${IMAGE_TAG:-latest}` (build: `./cms/Dockerfile`) | `"127.0.0.1:${HOST_PORT_CMS:-4101}:4201"` | `DATABASE_URI=mongodb://mongodb:27017/blog-cms`, `SITE_INTERNAL_URL=http://web:4100` |
| `web` | `ghcr.io/fan-jacky/blog.jacky.fan-web:${IMAGE_TAG:-latest}` (build: `./web/Dockerfile`) | internal `4100` | `PAYLOAD_URL=http://cms:4201`, `PUBLIC_PAYLOAD_URL=""` |
| `proxy` | `caddy:2-alpine` | `"${HOST_PORT_PROXY:-4100}:80"` | mounts `Caddyfile` |

Dockerfiles build on `node:26-alpine` with `pnpm@12.15.0`, prune
`devDependencies` before copying into the runner stage, upgrade Alpine packages
(`apk upgrade --no-cache`), remove bundled `npm`/`npx`/`yarn`/`corepack` from
the runner stages, run as non-root `USER node`, and define `HEALTHCHECK`
commands. The CMS image patches a Payload UI `Form` redirect (client-side
navigation inside Docker) before building, passes the build-time
`PAYLOAD_SECRET` placeholder inline instead of via `ARG`/`ENV`, and strips
`*.map` files from `.next` so production images ship no server source maps. The
web image builds with no CMS available.

---

## 10. Local development

Preferred: `pnpm dev` at the repo root, which runs `scripts/dev.sh`:

1. Pre-flight checks (Docker, pnpm, nc, dependencies, `cms/.env`).
2. `docker compose up -d mongodb` and waits for healthy.
3. Starts the CMS on `4101` unless a healthy instance already responds;
   kills stale/hung listeners.
4. Starts Astro on `4100` in the foreground.
5. `Ctrl+C` stops CMS + web; MongoDB keeps running.

Manual equivalent and port cleanup are documented in `AGENTS.md`.

Useful checks:

```bash
pnpm --dir web check    # astro check (types)
pnpm --dir web build    # production build, no CMS needed
pnpm --dir cms generate:types
```

---

## 11. Invariants and gotchas

- **Single origin.** Never hard-code `:4101` into browser-facing URLs; use
  relative `/api` paths or `PUBLIC_PAYLOAD_URL`. The CMS admin is always reached
  through `/admin` on the blog origin.
- **Keep the two caches in sync.** `web/src/lib/cache.ts` and
  `cms/src/hooks/revalidateSite.ts` share literal tag strings.
- **Every cacheable page declares tags.** A page that forgets `Astro.cache.set`
  will not be purged on publish.
- **Preview parity.** Astro renderers and `web/src/islands/preview/**` must
  render the same content. Changing block fields without updating both produces
  a preview that differs from the published page.
- **Sanitization is intentional.** CKEditor HTML is untrusted; add allow-list
  entries deliberately, never by disabling DOMPurify.
- **Do not cache failures.** Pages throw when the CMS is unreachable; only RSS
  and sitemap degrade to empty output.
- **Unpublished posts must not be cached as 404.** The article page explicitly
  sets `Astro.cache.set(false)` for missing slugs.
- **Draft autosave must not purge.** Preserve the `isAutosave` + visibility
  checks in the post hook.
- **Server Actions origins.** A new tunnel/domain requires
  `CMS_ALLOWED_ORIGINS` (or `PAYLOAD_PUBLIC_SITE_URL(S)`) or admin writes fail
  with E80.
- **Build vs runtime env.** `PUBLIC_*` is baked into the web image; changing it
  requires a rebuild. `PAYLOAD_URL`, secrets, and API keys are read at runtime.
- **`payload-types.ts` is generated and gitignored.** Regenerate after schema
  changes; do not hand-edit.
- **Cache is per process.** Restarting `web` empties it; the first request per
  page re-fetches from the CMS.
- **Node versions differ in intent.** Package `engines` track the active
  dependency ranges (`^22.23.5 || ^24.22.3 || >=26.13.1` at root/`cms`,
  `^22.23.4 || ^24.15.0 || >=26.0.0` in `web`), while Docker images use
  `node:26-alpine`. Keep Docker and local Node reasonably aligned.
- **Drafts require an authenticated read.** `posts.read` returns only
  `status: 'published'` to anonymous clients and denies anonymous `?draft=true`
  queries outright; unpublished drafts are never served to visitors. Draft
  preview authenticates as the admin (forwarded session) or with
  `PAYLOAD_API_KEY`.
- **GraphQL is off.** `POST /api/graphql` is 404 so there is no second query
  surface with its own `draft` argument.
- **Preview grant is HMAC-signed and slug-bound.** `/blog-api/preview` mints a
  `v1.<exp>.<slug>.<hmac>` token; drafts are served only when it verifies.
- **Uploaded SVGs are validated and served sandboxed.** `media` accepts
  `image/svg+xml` alongside raster images and `video/webm`; Payload rejects
  active SVG content on upload, and `modifyResponseHeaders` plus `Caddyfile`
  serve SVG files with
  `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'`
  and `X-Content-Type-Options: nosniff` so direct navigation on the site origin
  cannot execute script.
- **The CMS proxy only forwards an allow-listed path.** The live-preview proxy
  only forwards `posts/<id>` and `globals/<slug>`, never `/api/users` or
  `/api/payload-preferences`.

Known dead/stale areas (do not treat as behavior):

- `cms/src/editor/slate/codeBlock.ts` and its button/element are **not** wired
  into `payload.config.ts` or the generated import map; the Slate editor has no
  custom code block. Code blocks are a separate `codeBlock` content block.
- `@astrojs/rss` and `@astrojs/sitemap` are dependencies, but RSS/sitemap are
  hand-written endpoints; the integrations are not enabled.
- `README.md` still describes the old Nuxt version of the site.

---

## 12. Change guide

| Change | Files that must be updated |
|--------|----------------------------|
| New content block | `cms/src/blocks/<Block>.ts`, register in `Posts.ts` `content.blocks`, regenerate `payload-types.ts`, `web/src/types/payload.ts`, `web/src/components/content/ContentBlocksRenderer.astro`, `web/src/islands/preview/content/ContentBlocksRenderer.vue`, read-time extraction in `web/src/lib/payloadPost.ts` **and** `web/src/islands/preview/payloadPost.ts` |
| New CMS field rendered on the site | Collection/global schema, regenerate types, `web/src/types/payload.ts`, fetch/render code, cache tag choice |
| New page | `web/src/pages/*`, use `Base` + `NavBar`/`Footer`, declare `Astro.cache.set` tags, add to `sitemap.xml.ts` if indexable |
| New API endpoint | `web/src/pages/blog-api/*` with `prerender = false`; document it in §6 |
| New/changed cache tag | `web/src/lib/cache.ts`, `cms/src/hooks/revalidateSite.ts`, every page/endpoint that sets the tag, §7 |
| New env var | `web/.env.example` and/or `cms/.env.example`, root `.env.example`, `docker-compose.yml`, `AGENTS.md`/`SPEC.md` |
| New public origin/tunnel | `CMS_ALLOWED_ORIGINS` or `PAYLOAD_PUBLIC_SITE_URL(S)`, Payload CORS list, `docker-compose.yml` if needed |
| New routed path | `web/astro.config.mjs` dev proxy, `Caddyfile`, `docker-compose.yml` if the target changes, §2 |
| Styling change | relevant SCSS partial + `global.scss` import order; keep BEM and token usage |

---

## 13. Maintenance rule

`SPEC.md` is part of the change, not documentation written after the fact.
Whenever code changes behavior, contracts, routes, tags, env vars, or
invariants, update the affected section of this file **in the same change**.
Behavior-preserving refactors only need a SPEC update if they move files,
rename concepts, or change the change-guide matrix.
