# Proposal

## Why

A live UI/UX audit of `blog.jacky.fan` across desktop and mobile viewports in both light and dark themes uncovered several high-impact usability, readability, and accessibility issues: the home page's `Latest Writing` grid can remain hidden behind an empty void until deeply scrolled, the featured hero article is immediately duplicated in the grid below it, `/articles` and article neighbor lookups silently truncate at Payload's 10-post default, dark mode introduces severe contrast regressions (an inverted white About band, white-on-cream prose `<pre>` blocks, and low-contrast light text on the author avatar), and long technical articles lack the existing Table of Contents while stretching to ~100–110 characters per line. Addressing these issues together brings visual polish, reading comfort, tag discovery, and keyboard/reduced-motion accessibility up to the quality of the rest of the site.

## What Changes

- **Home feed & scroll reveal ergonomics**:
  - Observe individual `.article-card` elements with a low intersection threshold instead of hiding the entire `.article-grid` behind a single 15% container threshold.
  - Deduplicate the home page feed so `Latest Writing` renders `posts.slice(1, 7)` (falling back to `posts` only when fewer than two posts exist) instead of repeating `posts[0]`.
- **Complete published-post retrieval (no 10-post truncation)**:
  - Update `fetchPayloadPosts` / callers (`/articles`, `/articles/[...slug]`, `/rss.xml`, `/sitemap.xml`) to fetch all published posts (explicit pagination or high limit) instead of relying on Payload's default `limit=10`, so older posts appear in the archive, feeds, sitemap, and prev/next navigation.
- **Dark mode surface & contrast fixes**:
  - Keep `.site-section--dark` (`Hi, I'm Jacky`) on an elevated dark surface in dark mode rather than inverting `--bg-dark` to bright cream (`#f5f3ef`).
  - Introduce a dedicated code surface token (`--bg-code`) so `.article-prose pre` stays legible in dark mode instead of inheriting inverted `--bg-dark`.
  - Give `.article-author__avatar` and search inputs/icons theme-aware dark-mode colors with AA-compliant contrast.
- **Article reading layout, Table of Contents & anchor offset**:
  - Narrow desktop article prose width from `970px` to a comfortable reading measure (`720px–760px`) while pairing it with a restyled, BEM/token-based Table of Contents (sticky desktop sidebar rail + collapsible mobile disclosure with scroll-spy) rendered in both Astro and the Vue live-preview island.
  - Extend heading ID generation and TOC extraction to support `ckRichText` HTML headings in addition to `richText` Slate headings, fix the `"Table of Content"` label to `"Table of Contents"`, and add `scroll-padding-top` / `scroll-margin-top` so anchor jumps clear the fixed `64px` header.
- **Code block visual & copy polish**:
  - Align `.payload-code-block` to a warm dark surface with a subtle border, prevent `.article-prose pre` padding and template whitespace from creating a blank top gap above line 1, enlarge the copy button to a 36px+ hit target, and show an inline copied checkmark/state alongside the toast in both Astro and Vue preview.
- **Tag discovery & `/articles` filter UX**:
  - Display all post tags as clickable pills on article headers linking to `/articles?tag=<tag>`.
  - Sync `/articles` search, category/tag filter, and sort controls with URL query parameters (`?q=`, `?tag=`, `?sort=`), add clickable topic filter chips alongside or replacing the category dropdown, hide/disable `Reset` when filters are at defaults, and properly pluralize the article count (`1 article` vs `N articles`).
- **Graceful media fallbacks**:
  - Render designed typographic/tag fallback content inside `.blog-hero__placeholder`, `.article-card__placeholder`, `.article-list-item__placeholder`, and `.article-page__hero-placeholder` when a post has no featured image, and handle runtime image load failures cleanly instead of displaying raw browser broken-image alt text.
- **Accessibility, motion hygiene & CSS cleanup**:
  - Add `Escape`-to-close, focus trapping, and focus restoration to the mobile navigation overlay (`NavBar.astro` and `NavBar.vue`).
  - Respect `@media (prefers-reduced-motion: reduce)` in CSS and skip `LocomotiveScroll` (Lenis) smooth-scrolling initialization when reduced motion is preferred.
  - Add `aria-pressed` and state-reflective accessible labels on `.theme-toggle`, and ensure the keyboard shortcut does not conflict with Chrome/Edge's `Ctrl+Shift+D` ("Bookmark All Tabs") default (or provide a non-conflicting alternative while updating `SPEC.md`).
  - Fix the out-of-order `@media (max-width: 520px)` block appearing after `@media (max-width: 480px)` in `web/src/styles/_responsive.scss`.
  - Add an `/rss.xml` fallback link to `Footer.astro` and `Footer.vue`.

## Capabilities

### New Capabilities
<!-- No new top-level capability is introduced; all changes refine existing public-site and live-preview behavior. -->

### Modified Capabilities
- `public-site`: Full published-post retrieval without 10-post truncation, deduplicated home feed, per-card scroll reveal with reduced-motion support, dark-mode surface/contrast guarantees, comfortable article measure with rendered TOC (`richText` + `ckRichText`) and anchor scroll offset, code block formatting and inline copy feedback, multi-tag clickable pills and URL-synced `/articles` filtering, media fallback/error handling, accessible mobile nav/theme toggle, responsive breakpoint ordering, and RSS footer link.
- `live-preview`: Preserve Astro/Vue rendering parity for the restyled rendered TOC (`richText` + `ckRichText`), multi-tag pills, code block padding and copy feedback, media placeholders/error fallbacks, and accessible `NavBar.vue` / `Footer.vue` behavior.

## Impact

- **Affected frontend code (`web/`)**:
  - Pages & data layer: `web/src/lib/payload.ts`, `web/src/lib/payloadPost.ts`, `web/src/lib/ckHtml.ts`, `web/src/layouts/Base.astro`, `web/src/pages/index.astro`, `web/src/pages/articles/index.astro`, `web/src/pages/articles/[...slug].astro`, `web/src/pages/rss.xml.ts`, `web/src/pages/sitemap.xml.ts`.
  - Astro components: `web/src/components/shared/NavBar.astro`, `web/src/components/shared/Footer.astro`, `web/src/components/article/Document.astro`, `web/src/components/article/TableOfContent.astro`, `web/src/components/content/PayloadCodeBlock.astro`.
  - Vue live-preview island: `web/src/islands/preview/PreviewIsland.vue`, `web/src/islands/preview/Document.vue`, `web/src/islands/preview/TableOfContent.vue`, `web/src/islands/preview/NavBar.vue`, `web/src/islands/preview/Footer.vue`, `web/src/islands/preview/content/PayloadCodeBlock.vue`, `web/src/islands/preview/payloadPost.ts`.
  - Stylesheets: `web/src/styles/_tokens.scss`, `_reset.scss`, `_layout.scss`, `_header.scss`, `_hero.scss`, `_articles.scss`, `_article-detail.scss`, `_dark-mode.scss`, `_decorations.scss`, `_components.scss`, `_mobile-nav.scss`, `_responsive.scss`.
- **Documentation (`SPEC.md`)**: Requires updates in the same change to `§5.2 Routes`, `§5.3 Rendering components`, `§5.4 Live-preview island (Vue)`, `§5.5 Data layer`, and `§5.6 Styling` (including TOC extraction from `ckRichText`, full published-post fetching, home recent slice, URL-synced filtering, reduced-motion handling, and theme shortcut).
- **No changes to**: CMS collections/globals/schemas (`cms/`), MongoDB data, `/blog-api/*` contracts, cache tag names (`web/src/lib/cache.ts`, `cms/src/hooks/revalidateSite.ts`), proxy routing (`web/astro.config.mjs`, `Caddyfile`), or environment variables.

## Out of Scope

- CMS schema, collection, global, or block changes (`cms/`), including regenerating `cms/src/payload-types.ts`.
- Editing CMS database content (such as updating the About page Colophon's "Nuxt 3" text or re-uploading broken local dev media files).
- Server-side archive pagination or new `/blog-api/*` endpoints.
- Changes to `scripts/dev.sh` (Astro 7 dev daemonization behavior) or Docker/Caddy deployment configuration.
