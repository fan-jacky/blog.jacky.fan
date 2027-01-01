# Design

## Context

See `proposal.md` for motivation and scope. `blog.jacky.fan` serves public pages from Astro 7 (`output: 'server'`) with an in-memory route cache (`web/src/lib/cache.ts`), while draft live preview renders through a standalone client-only Vue island (`web/src/islands/preview/`) that mirrors Astro components and maintains its own helper copy (`web/src/islands/preview/payloadPost.ts`). Both renderers consume shared SCSS partials under `web/src/styles/` and shared CKEditor sanitization in `web/src/lib/ckHtml.ts`.

### System Surface Audit

- **Cache tags (`web/src/lib/cache.ts`, `cms/src/hooks/revalidateSite.ts`)**: No tag names or invalidation triggers change. Existing tags (`posts`, `post:<slug>`, `site-settings`, `about`, `media`) and `Astro.cache.set(false)` for 404/preview routes remain intact.
- **`/blog-api/*` endpoints**: No endpoints added or removed. `GET /blog-api/payload-posts` keeps its existing `?limit=` behavior (clamped `1..50` when provided; uses `fetchPayloadPosts` default otherwise, or explicit limit when passed).
- **Proxy routes (`web/astro.config.mjs`, `Caddyfile`)**: Unchanged. Single-origin routing (`/admin`, `/_next/*`, `/api/*`, `/preview/*` → CMS; everything else → Astro) and relative media URLs (`PUBLIC_PAYLOAD_URL=""`) remain unchanged.
- **Environment variables**: None added, removed, or renamed.

## Goals / Non-Goals

**Goals:**
- Deliver all ten UI/UX improvements coherently across Astro pages, shared SCSS tokens/partials, and the Vue live-preview island without breaking decoupled builds (`pnpm --dir web build` with no CMS) or security/caching invariants.
- Keep `ckRichText` heading IDs deterministic and sanitized post-DOMPurify so TOC anchor links work identically in Astro SSR and Vue live preview.
- Preserve progressive enhancement: pages remain readable and navigable without JavaScript (e.g., CSS-safe reveal fallback, native `<details>` mobile TOC, server-rendered full archive).

**Non-Goals:**
- Adding a client-side framework or hydration island to public pages (only `/cms-preview/*` uses Vue).
- Introducing new npm dependencies for TOC, icons, or focus trapping (vanilla inline scripts + native HTML `<details>` and lightweight focus helpers suffice).
- Changing Payload CMS collections, globals, or MongoDB records.

## Decisions

### 1. Full published-post fetching in `fetchPayloadPosts`
- **Decision**: Support fetching all matching published posts via paginated collection traversal in `fetchPayloadPosts` (e.g., an option `all: true` or looping `page` with `limit: 100` while `hasNextPage` is true), and use it in `/articles`, `/articles/[...slug]`, `/rss.xml`, and `/sitemap.xml`. Keep `/` fetching only what it needs (`limit: 7` for 1 hero + 6 distinct recent cards).
- **Rationale**: Payload REST `GET /api/posts` defaults to `limit=10`, which silently drops older posts on archive, detail neighbor/related lookups, RSS, and sitemap. Paginating with `limit: 100` scales cleanly past 100 posts without hard-coding an arbitrary ceiling, while `/` stays lightweight by requesting `limit: 7`.
- **Alternatives considered**: Passing a fixed `limit: 1000` everywhere (simpler, but still silently truncates if the blog ever passes the cap and transfers unnecessary payload on `/`).

### 2. Per-card scroll reveal and reduced-motion discipline
- **Decision**: Replace container-level `.article-grid.reveal-stagger` observation with per-card observation (`threshold: 0.05`, `rootMargin: '0px 0px 80px 0px'`, short staggered transition delay computed per viewport batch or index modulo column count). Add `@media (prefers-reduced-motion: reduce)` in `_decorations.scss` / `_reset.scss` to disable reveal animations and hover transforms, and guard `LocomotiveScroll` initialization in `Base.astro` behind `!window.matchMedia('(prefers-reduced-motion: reduce)').matches`.
- **Rationale**: Observing a tall grid container at `threshold: 0.15` caused blank voids on desktop and mobile. Observing cards individually reveals each card right as it nears the viewport, and guarding Lenis honors OS accessibility preferences.
- **Alternatives considered**: Removing scroll reveals completely (loses subtle motion polish; per-card low-threshold reveal keeps polish without hiding content).

### 3. Dark-mode surface tokens without light inversion
- **Decision**: Keep `--bg-dark` / `.site-section--dark` dark in dark mode (`#1c1916` with `1px solid var(--border)` top/bottom border and light `#f0ede6` ink, `--accent` link) rather than flipping to cream `#f5f3ef`. Introduce `--bg-code` (`#1a1816` in both light and dark, with subtle border in dark mode) and use it for both `.article-prose pre` and `.payload-code-block`. Add explicit dark-mode styling for `.article-author__avatar` (e.g., `rgba(139, 168, 224, 0.18)` over `--bg-tertiary`) and replace hardcoded `#8a857d` on search icon/placeholder with `var(--text-muted)`.
- **Rationale**: Inverting `--bg-dark` to cream caused three separate defects (glaring white home section, white-on-cream prose `<pre>`, and broken link color overrides). Explicit semantic surface tokens eliminate these regressions cleanly.
- **Alternatives considered**: Keeping the inverted band and adding one-off dark overrides for `<pre>` (still leaves a glaring full-width white band in dark mode).

### 4. Article layout, Table of Contents (`richText` + `ckRichText`), and preview parity
- **Decision**:
  - **Shared post-sanitization heading IDs in `web/src/lib/ckHtml.ts`**: Extend `sanitizeCkHtml(html, headingIds?)` (or add a companion helper sharing `createHeadingId` deduplication) so that **after** DOMPurify strips untrusted attributes (note: `id` stays excluded from `ALLOWED_ATTR` so untrusted HTML cannot inject arbitrary DOM IDs), the sanitizer assigns deterministic, deduplicated `id` attributes to `h1`–`h6` elements. Use the exact same deduplication sequence across a post's ordered `richText` and `ckRichText` blocks so heading IDs never collide across mixed blocks.
  - **TOC extraction**: Update `extractContentBlocksTableOfContents` in **both** `web/src/lib/payloadPost.ts` and `web/src/islands/preview/payloadPost.ts` to extract `h2`/`h3` (or `h1`–`h6`) headings from both `richText` and `ckRichText` blocks in document order using the same shared `headingIds` map.
  - **Layout & components**: Narrow `.article-page__header` and `.article-page__prose-col` to `740px` (`max-width: 740px`). When TOC links exist, render a two-column desktop grid (`minmax(0, 740px) 240px` at `≥1120px`) with a sticky restyled BEM `TableOfContent.astro` (and matching `web/src/islands/preview/TableOfContent.vue`) on the right, and a collapsible `<details class="article-toc article-toc--mobile">` disclosure above the article body below `1120px`. When a post has no headings, omit the TOC and keep the `740px` column centered.
  - **Scroll-spy & anchor offset**: Add `scroll-padding-top: 5.5rem` on `html` and `scroll-margin-top: 5.5rem` on `.article-prose h1..h6`. Add a lightweight `IntersectionObserver` script in `TableOfContent.astro` (and `onMounted` observer in `TableOfContent.vue`) to toggle `.article-toc__link--active` and `aria-current="true"`.
- **Rationale**: Keeping heading ID assignment post-DOMPurify preserves the security invariant while unifying `richText` and `ckRichText` TOC behavior across both published pages and live preview.
- **Alternatives considered**: Rendering TOC only from `richText` blocks (leaves CKEditor-authored posts without TOC); allowing `id` in DOMPurify `ALLOWED_ATTR` (rejected because untrusted HTML could clobber page landmark IDs like `#main-content`).

### 5. Code block padding and inline copy confirmation
- **Decision**: Scope `.article-prose pre:not(.payload-code-block__pre)` in `_article-detail.scss` so prose `<pre>` padding never bleeds onto `.payload-code-block__pre`, remove stray template whitespace inside `<code>` in both `PayloadCodeBlock.astro` and `PayloadCodeBlock.vue`, warm the container surface to `var(--bg-code)` with a subtle border, enlarge `.payload-code-block__copy` to `36px × 36px` (or pill with icon + text), and swap the icon to a checkmark (`data-copied="true"`) for 2 seconds alongside the existing toast.
- **Rationale**: Fixes the visible empty line above line 1, improves touch ergonomics, and puts feedback right where the user clicked.

### 6. Multi-tag pills and URL-synced `/articles` filtering
- **Decision**:
  - Render all parsed tags (`parsePayloadTags(post.tags)`) as clickable `.tag-pill` links to `/articles?tag=<encodeURIComponent(tag)>` in `Document.astro` and `Document.vue` (keeping cards concise with primary tag or up to 2 tags).
  - On `/articles`, read `?q=`, `?tag=`, and `?sort=` on load to initialize controls and filter immediately; update the URL via `history.replaceState` on input/filter changes. Add a horizontal scrollable/wrapping row of clickable topic chips (`All` + unique tags) synced with the filter state (replacing or pairing cleanly with the category select), toggle `hidden` on `.article-listing__reset` when filters match defaults, and format count as `${n} ${n === 1 ? 'article' : 'articles'}`.
- **Rationale**: Browser Back preserves filter context, tag links from articles land directly on a filtered topic view, and topic chips make a 10–30 post archive faster to scan than a dropdown.

### 7. Media placeholders and broken-image fallback
- **Decision**: Create a reusable fallback presentation inside `__placeholder` elements (rendering the post's primary tag or subtle geometric monogram/title) across `index.astro`, `articles/index.astro`, `Document.astro`, and `Document.vue`. For rendered featured `<img>` tags, render the fallback container behind or swap via a small delegated `error` event listener (`capture: true`) that hides the failed `<img>` and reveals the designed placeholder sibling.
- **Rationale**: Eliminates blank grey boxes and ugly browser broken-image icons without hiding legitimate media or changing Payload media URLs.

### 8. Accessibility, theme toggle shortcut, footer RSS, and responsive CSS cascade
- **Decision**:
  - **Mobile nav overlay (`NavBar.astro`, `NavBar.vue`)**: Add `Escape` key handler, focus trap cycling between `.mobile-nav-overlay__close` and overlay links while open, focus `.mobile-nav-overlay__close` on open, and restore focus to `.mobile-nav-toggle` on close.
  - **Theme toggle (`Base.astro`, `NavBar.astro`, `NavBar.vue`)**: Sync `aria-pressed` (`"true"` when dark, `"false"` when light) and dynamic `aria-label` (`Switch to light mode` / `Switch to dark mode`) on boot and every toggle. Change keyboard shortcut from `Ctrl+Shift+D` (conflicts with Chrome/Edge "Bookmark All Tabs") to `Alt+Shift+D` (and update `title` attribute and `SPEC.md`).
  - **Footer (`Footer.astro`, `Footer.vue`)**: Append `{ label: 'RSS', linkType: 'internal', internalPath: '/rss.xml' }` to the default fallback links array.
  - **Responsive cascade (`_responsive.scss`)**: Reorder media queries strictly descending: `900px` → `768px` → `640px` → `520px` → `480px` → `400px`.
- **Rationale**: Resolves keyboard traps, screen-reader state gaps, browser shortcut collision, RSS discoverability, and CSS cascade ordering.

### Astro & Vue Preview Island Parity Matrix

| Area | Astro files | Vue preview island files |
|------|-------------|--------------------------|
| Article layout, multi-tag pills, placeholders | `web/src/components/article/Document.astro` | `web/src/islands/preview/Document.vue` |
| Rendered Table of Contents + scroll-spy | `web/src/components/article/TableOfContent.astro`, `web/src/pages/articles/[...slug].astro` | `web/src/islands/preview/TableOfContent.vue`, `web/src/islands/preview/PreviewIsland.vue` |
| Shared `ckRichText` heading IDs & TOC extraction | `web/src/lib/ckHtml.ts`, `web/src/lib/payloadPost.ts`, `web/src/components/content/ContentBlocksRenderer.astro` | `web/src/lib/ckHtml.ts`, `web/src/islands/preview/payloadPost.ts`, `web/src/islands/preview/content/ContentBlocksRenderer.vue` |
| Code block padding & inline copy state | `web/src/components/content/PayloadCodeBlock.astro` | `web/src/islands/preview/content/PayloadCodeBlock.vue` |
| NavBar focus/Escape/theme `aria-pressed` | `web/src/components/shared/NavBar.astro`, `web/src/layouts/Base.astro` | `web/src/islands/preview/NavBar.vue` |
| Footer default RSS link | `web/src/components/shared/Footer.astro` | `web/src/islands/preview/Footer.vue` |

## Risks / Trade-offs

- **DOMPurify + heading ID consistency across server and client**: `isomorphic-dompurify` runs in Node during Astro SSR and in the browser inside Vue live preview; using `DOMPurify.sanitize(..., { RETURN_DOM: true })` in both environments ensures identical DOM traversal, but `ckRichText` TOC extraction must share the exact same `headingIds` `Map` progression as `SlateRenderer` when a post mixes `richText` and `ckRichText` blocks. → Mitigation: pass a shared `headingIds: Map<string, number>` across blocks in `ContentBlocksRenderer.astro`, `ContentBlocksRenderer.vue`, `web/src/lib/payloadPost.ts`, and `web/src/islands/preview/payloadPost.ts`.
- **Theme shortcut change (`Ctrl+Shift+D` → `Alt+Shift+D`)**: Existing users accustomed to `Ctrl+Shift+D` would notice the shortcut change. → Mitigation: update button `title` tooltip and `SPEC.md §5.3` so the new non-conflicting shortcut is discoverable.
- **Paginated `fetchPayloadPosts` latency on very large archives**: Fetching multiple pages sequentially adds round-trips if the blog grows beyond 100 posts. → Mitigation: use `limit: 100` per page (single request for up to 100 posts, matching today's single round-trip while remaining unbounded), and route cache (`PAGE_CACHE`) amortizes renders between CMS publishes.
- **Image `onerror` fallback on SSR HTML**: If a broken image fails before the deferred module script attaches a listener, the `error` event could be missed. → Mitigation: check already-settled broken images (`img.complete && img.naturalWidth === 0`) on script init in addition to listening for `error` events with `capture: true`.
