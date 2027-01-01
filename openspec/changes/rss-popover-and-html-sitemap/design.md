# Design

## Context

See `proposal.md` for motivation and scope.

Current frontend architecture constraints that shape this design:
- `web/src/layouts/Base.astro` wraps every public HTML page **and** `/cms-preview/[slug].astro` (which mounts `PreviewIsland.vue`).
- Footer links are driven by Payload CMS `SiteSettings.footerLinks` (`cms/src/globals/SiteSettings.ts`) with hardcoded fallbacks in `Footer.astro` and `Footer.vue`. Stored CMS entries may already point to `/rss.xml` and `/sitemap.xml`.
- Article pages also render an RSS link inside the author card in both `web/src/components/article/Document.astro` and `web/src/islands/preview/Document.vue`.
- Astro runs `output: 'server'` with per-process `memoryCache({ max: 200 })`, so every cacheable HTML route must call `Astro.cache.set` with tags synchronized to `cms/src/hooks/revalidateSite.ts`, and must throw on CMS failure rather than caching empty output.
- Client behavior across the site uses small inline scripts with no general client-side framework; CSS follows BEM partials imported in `web/src/styles/global.scss` using design tokens from `_tokens.scss`.

## Goals / Non-Goals

**Goals:**
- Provide a single, zero-duplication, accessible, theme-aware RSS subscribe popover (`#rss-popover`) invoked declaratively from any RSS trigger across Astro pages and the Vue live-preview island.
- Deliver an editorial, responsive, cache-tagged `/sitemap` HTML page using the site's existing design system and full published-post retrieval.
- Normalize legacy `/rss.xml` and `/sitemap.xml` footer links cleanly in the frontend without requiring CMS schema changes or manual database edits.
- Expose standard `<head>` auto-discovery link tags and `robots.txt` for feed readers and search crawlers, and include all indexable routes in `/sitemap.xml`.

**Non-Goals:**
- No CMS `posts`/`media`/`users` collection or revalidation hook modifications (`cms/src/hooks/` stays untouched).
- No client-side XSLT or `Accept`-header content negotiation on `/rss.xml` or `/sitemap.xml`.
- No new `/blog-api/*` endpoints, no new cache tags, no proxy routing changes, and no new environment variables.

## Decisions

### 1. Single shared `RssPopover.astro` rendered once in `Base.astro` using native HTML Popover API
- **Decision**: Render `<RssPopover />` (`<section id="rss-popover" popover="auto" aria-labelledby="rss-popover-title">`) once inside `Base.astro`. Every RSS trigger across the site—`Footer.astro`, `Footer.vue`, `Document.astro`, `Document.vue`, and `sitemap.astro`—uses a native `<button type="button" popovertarget="rss-popover">`.
- **Rationale**:
  - `popover="auto"` with `popovertarget` provides top-layer stacking, light-dismiss on outside click, `Escape`-to-close, focus restoration, and implicit trigger-to-popover anchoring natively with zero JavaScript.
  - Because `/cms-preview/[slug].astro` also uses `Base.astro`, Vue preview components (`Footer.vue`, `Document.vue`) get identical popover behavior simply by rendering `popovertarget="rss-popover"`—achieving Astro/Vue preview parity without duplicating markup, styles, or Vue modal state.
  - Following Modern Web Guidance (`viewport-aware-dropdowns`), the trigger and panel model a **button-revealing-an-action-panel** (not an ARIA menu), so we intentionally omit `role="menu"`, `role="menuitem"`, and `aria-haspopup` and rely on standard landmark/button semantics (`aria-labelledby`, `<button>`, `<input readonly>`, `<a target="_blank" rel="noopener noreferrer">`).
- **Alternatives considered**:
  - *Intercepting `<a href="/rss.xml">` clicks with JS*: Breaks native `popovertarget` implicit anchoring, mixes navigation (`<a>`) and disclosure (`<button>`) semantics, and requires manual focus/light-dismiss plumbing.
  - *Per-component popover instances*: Duplicates DOM and scripts across footer and author card and risks stale state when multiple triggers exist on the same page.

### 2. Progressive CSS Anchor Positioning + graceful fallback (no anchor polyfill)
- **Decision**: Anchor `#rss-popover` to whichever `popovertarget` button invoked it using CSS Anchor Positioning gated strictly inside `@supports (position-area: block-end)`:
  - Inside `@supports (position-area: block-end)`: set `inset: auto; margin: 0.75rem 0; position-area: block-start span-inline-start; position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;` so footer triggers naturally open upward and author-card triggers flip cleanly at viewport edges.
  - Inside `@supports not (position-area: block-end)` (e.g. Firefox) and on narrow mobile viewports (`@media (max-width: 640px)`): render `#rss-popover` as a centered floating card (desktop) or fixed bottom sheet (mobile) with a subtle translucent `::backdrop`.
  - Gate entry/exit motion using separate `transition-property: opacity, transform, display, overlay`, `transition-duration: 0.26s`, `transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1)`, and `transition-behavior: allow-discrete` (never inside `transition` shorthand), paired with `@starting-style` and `:where(:not([data-closing]))` + JS close-button fallback for Safari/Firefox top-layer exits, and `transition-duration: 0s` under `@media (prefers-reduced-motion: reduce)`.
  - For pre-Baseline browsers lacking `popover` (`!Object.hasOwn(HTMLElement.prototype, 'popover')`), conditionally lazy-load `@oddbird/popover-polyfill` via dynamic `import('@oddbird/popover-polyfill')` (code-split by Vite so modern browsers download zero polyfill bytes), combine `:is(:popover-open, .\:popover-open)` in CSS, and hide un-opened popovers under `@supports not selector(:popover-open)`.
- **Rationale**: Keeps zero polyfill runtime overhead on modern browsers, avoids stranding the popover at `(0, 0)` in browsers without anchor positioning, and follows `modern-web-guidance` fallback discipline.
- **Alternatives considered**:
  - *Shipping `@oddbird/css-anchor-positioning` or Floating UI*: Adds runtime positioning JS and requires explicit unique `anchor-name` pairs per trigger; unnecessary since a centered card / mobile bottom sheet is an equally polished fallback in Firefox.

### 3. Popover content, CMS configurability, visual design, and clipboard UX
- **Decision**: Add an `rssPopover` group to `cms/src/globals/SiteSettings.ts` (`title`, `description`, `feedUrl`, `readerLinks[]`, `footerText`, `learnMoreLabel`, `learnMoreUrl`) and read it in `RssPopover.astro` (wrapped in `try/catch` with built-in defaults so standalone `/404` renders remain resilient, and sanitizing every CMS URL to `https:`, `http:`, or site-relative `/...` paths). Existing `revalidateSiteSettingsAfterChange` purges `site-settings` immediately on save. Structure `#rss-popover` with four crisp editorial layers styled with `_tokens.scss` tokens (`--bg-primary`, `--bg-secondary`, `--border`, `--accent`, `--accent-light`, `--radius-lg`, `--font-sans`, `--font-mono`):
  1. **Header**: Small RSS icon badge + `<h2 id="rss-popover-title">Subscribe via RSS</h2>` + close button (`popovertarget="rss-popover" popovertargetaction="hide"`, `aria-label="Close RSS popover"`).
  2. **Copy URL field**: Short 1-line helper text + a joined pill/field group containing `<input type="text" readonly value="https://blog.jacky.fan/rss.xml" aria-label="RSS feed URL">` (clicking selects the full URL) and a primary `--accent` **Copy** button. Clicking **Copy** writes the URL via `navigator.clipboard.writeText(...)` (with `input.select()` fallback), toggles `data-copied="true"` for 2 seconds with a checkmark icon + `"Copied"` label, and announces `"RSS feed URL copied to clipboard"` via an `aria-live="polite"` visually hidden status region.
  3. **Quick actions**: Compact row of external action chips for **Feedly** (`https://feedly.com/i/subscription/feed/https%3A%2F%2Fblog.jacky.fan%2Frss.xml`), **Inoreader** (`https://www.inoreader.com/?add_feed=https%3A%2F%2Fblog.jacky.fan%2Frss.xml`), and **Raw XML** (`/rss.xml`), each with `target="_blank" rel="noopener noreferrer"`.
  4. **Onboarding footer**: Muted single-line footer: `"New to RSS?"` + `<a href="https://aboutfeeds.com" target="_blank" rel="noopener noreferrer">Learn how feeds work →</a>`.
- **Rationale**: Covers power users (1-click copy or raw XML), web reader users (Feedly/Inoreader), and newcomers (About Feeds) in a compact ~360px card that matches the blog's warm minimal aesthetic in both light and dark modes.

### 4. Frontend normalization of CMS `SiteSettings.footerLinks`
- **Decision**: Add a tiny shared helper (or matching inline classifier in `Footer.astro` and `Footer.vue`) that inspects each footer link:
  - Internal paths normalizing to `/rss.xml` (case-insensitive, ignoring trailing slash) render as `<button type="button" class="site-footer__link-button" popovertarget="rss-popover">{link.label}</button>` styled identically to footer `<a>` links.
  - Internal paths normalizing to `/sitemap.xml` are rewritten to `/sitemap` so `<a href="/sitemap">{link.label}</a>` routes visitors to the HTML directory.
  - Update the hardcoded fallback `footerLinks` in both `Footer.astro` and `Footer.vue` so the default Sitemap entry uses `internalPath: '/sitemap'`.
- **Rationale**: Existing production MongoDB `site_settings` records with `/rss.xml` and `/sitemap.xml` immediately get the new UX upon deploy with zero CMS schema or database migration. External URLs and any other internal paths remain untouched.

### 5. Editorial `/sitemap` HTML page + `/sitemap.xml` and `robots.txt` alignment
- **Decision**:
  - Create `web/src/pages/sitemap.astro` using `Base`, `NavBar`, and `Footer`, styled in a new BEM partial `web/src/styles/_sitemap.scss` imported in `global.scss` (before `_responsive.scss`).
  - Declare `Astro.cache.set({ ...PAGE_CACHE, tags: [CACHE_TAGS.posts, CACHE_TAGS.siteSettings] })`.
  - Fetch all published posts via `fetchPayloadPosts({ all: true, depth: 0, draft: false, onlyPublished: true })`. Let CMS errors propagate (matching all other HTML routes so failures are never cached).
  - Derive three human-scannable sections plus a discreet feeds card:
    1. **Core Pages**: Stacked full-width editorial rows inside a single bordered list for `/` (Home), `/articles` (All Articles), and `/about` (About) with concise descriptions and a hover arrow.
    2. **Topics**: Unique tags parsed via `parsePayloadTags` (deduplicated case-insensitively while preserving first-seen display casing), sorted alphabetically with article counts, linking to `/articles?tag=<encodeURIComponent(tag)>`.
    3. **Articles by Year**: Published posts grouped by `new Date(post.publishedDate).getUTCFullYear()` descending (with a trailing `Undated` group if any post lacks a valid date), rendering formatted date (`MMM DD`), article title link (`/articles/<slug>`), and primary tag pill.
    4. **Follow via RSS callout**: Spacious bottom panel with human-friendly copy ("Follow via RSS" / "Subscribe in your favorite feed reader to get new posts as they’re published.") and a single `Subscribe via RSS` button (`popovertarget="rss-popover"`), omitting any raw XML sitemap button from human UI.
  - Update `web/src/pages/sitemap.xml.ts` static entries to include `/`, `/articles`, `/about`, and `/sitemap` alongside all `/articles/<slug>` URLs, while keeping its graceful CMS fallback intact.
  - Add `<link rel="alternate" type="application/rss+xml" title="Jacky FAN's Blog — RSS Feed" href="/rss.xml" />` and `<link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml" />` in `web/src/layouts/Base.astro`.
  - Add static `web/public/robots.txt`:
    ```txt
    User-agent: *
    Allow: /
    Disallow: /admin/
    Disallow: /api/
    Disallow: /preview/
    Disallow: /cms-preview/
    Disallow: /blog-api/

    Sitemap: https://blog.jacky.fan/sitemap.xml
    ```

### 6. Architecture & Infrastructure Impact Summary
- **Astro (`web/src/`)**: `Base.astro`, new `RssPopover.astro`, `Footer.astro`, `Document.astro`, new `pages/sitemap.astro`, `pages/sitemap.xml.ts`, new `public/robots.txt`, new `styles/_sitemap.scss`, updated `_footer.scss`, `_article-detail.scss`, `_components.scss`, `_responsive.scss`, `global.scss`.
- **Vue preview island (`web/src/islands/preview/`)**: `Footer.vue` (RSS button with `popovertarget="rss-popover"`, `/sitemap.xml` → `/sitemap` normalization, fallback updated to `/sitemap`) and `Document.vue` (author-card RSS icon switched from `<a href="/rss.xml">` to `<button type="button" popovertarget="rss-popover">`). `payloadPost.ts` requires no changes.
- **Cache tags**: No new tags; `/sitemap` reuses existing `CACHE_TAGS.posts` and `CACHE_TAGS.siteSettings` (`web/src/lib/cache.ts` and `cms/src/hooks/revalidateSite.ts` remain unchanged and synchronized).
- **`/blog-api/*` endpoints**: None added or modified.
- **Proxy routes (`web/astro.config.mjs`, `Caddyfile`)**: No changes needed; `/sitemap` and `/robots.txt` fall through to Astro's catch-all route in both dev and production.
- **Environment variables**: None added or modified.

## Risks / Trade-offs

- **[Browsers without CSS Anchor Positioning (e.g. Firefox) will not tether `#rss-popover` directly to the clicked button]** → Gate anchor rules inside `@supports (position-area: block-end)` so unsupported browsers cleanly present a centered floating card (or mobile bottom sheet) with a subtle `::backdrop`, never a mispositioned `(0, 0)` box.
- **[Older browsers lacking native Popover API]** → Feature-detect `!Object.hasOwn(HTMLElement.prototype, 'popover')` and conditionally lazy-load `@oddbird/popover-polyfill` only when missing, paired with `:is(:popover-open, .\:popover-open)` styling.
- **[Clipboard API unavailable in non-HTTPS or restricted contexts]** → Keep the canonical URL inside a selectable `<input readonly>` and fall back to selecting the input text if `navigator.clipboard.writeText` rejects, so users can still copy manually.
- **[Site footer links edited in CMS to an absolute URL like `https://blog.jacky.fan/rss.xml`]** → Match internal paths (`/rss.xml`, `/sitemap.xml`) cleanly and optionally recognize same-origin absolute `/rss.xml` URLs if entered as external links, while leaving unrelated external URLs untouched.
- **[Preview island `<Footer.vue>` and `<Document.vue>` run client-side inside `Base.astro`]** → Because `#rss-popover` is SSR-rendered by `Base.astro`, `popovertarget="rss-popover"` resolves in the DOM as soon as Vue mounts; verify both published pages and `/cms-preview/<slug>` during testing.
