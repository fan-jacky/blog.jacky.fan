# Proposal

## Why

Clicking the `RSS` or `Sitemap` links in the site footer—or the RSS icon in an article's author card—currently navigates visitors directly to raw XML (`/rss.xml` and `/sitemap.xml`). With client-side XSLT removed from major browsers (Chrome 158+ and aligned engines), raw XML displays as intimidating, unstyled code for human visitors instead of a helpful subscription experience or a navigable directory of the site. Replacing raw-XML navigation with a modern interactive RSS subscribe popover (Pattern B) and a human-readable HTML sitemap page at `/sitemap` (Pattern 1), while adding standard machine-discovery metadata (`<head>` link tags and `robots.txt`), gives both human visitors and feed readers/crawlers the experience they expect.

## What Changes

- **Modern RSS subscribe popover (Pattern B)**:
  - Introduce a shared, theme-aware RSS subscribe popover (`#rss-popover`) built with the native HTML Popover API (`popover="auto"`) and progressive CSS Anchor Positioning (falling back cleanly to a centered card / mobile bottom sheet where anchor positioning is unavailable).
  - Include inside the popover: CMS-configurable heading, description, canonical feed URL (`SiteSettings.rssPopover`, defaulting to `https://blog.jacky.fan/rss.xml`) with a one-click **Copy** button and inline copied state/feedback, configurable quick-open reader links (defaulting to Feedly, Inoreader, and Raw XML), a configurable onboarding footer link (defaulting to `https://aboutfeeds.com`), smooth top-layer entry/exit transitions, and a close control.
  - Wire every frontend RSS trigger—footer links resolving to `/rss.xml` (whether from CMS `SiteSettings.footerLinks` or the default fallback) and the article author card RSS button—to invoke `#rss-popover` as semantic `<button type="button" popovertarget="rss-popover">` controls instead of navigating to raw XML, in both Astro (`Footer.astro`, `Document.astro`) and the Vue preview island (`Footer.vue`, `Document.vue`).
  - Keep `/rss.xml` intact as a valid, machine-readable RSS 2.0 endpoint and advertise it via `<link rel="alternate" type="application/rss+xml">` in `Base.astro`.
- **Human-readable HTML Sitemap page (Pattern 1)**:
  - Add a new server-rendered, cache-tagged `/sitemap` route (`web/src/pages/sitemap.astro`) that displays a clean, spacious editorial directory of the blog: core pages (`/`, `/articles`, `/about`) in an uncluttered stacked list, topics extracted from published posts (with post counts linking to `/articles?tag=<tag>`), published articles grouped chronologically by publication year, and a human-friendly "Follow via RSS" callout triggering `#rss-popover`.
  - Update footer default links in `Footer.astro` and `Footer.vue` to point `Sitemap` to `/sitemap`, and normalize any CMS-configured internal footer link pointing to `/sitemap.xml` to `/sitemap` so existing CMS `SiteSettings` entries route humans to the HTML directory without requiring a manual CMS data migration.
  - Keep `/sitemap.xml` strictly machine-readable XML for search engines, expand its static route list to include all indexable public HTML routes (`/`, `/articles`, `/about`, `/sitemap`) alongside published `/articles/<slug>` entries, advertise it via `<link rel="sitemap" type="application/xml">` in `Base.astro`, and add `web/public/robots.txt` declaring `Sitemap: https://blog.jacky.fan/sitemap.xml` while disallowing admin/internal routes.

## Capabilities

### New Capabilities
<!-- No new top-level capability is introduced; this change extends existing public-site, live-preview, and cache-revalidation capabilities. -->

### Modified Capabilities
- `public-site`: Add the `/sitemap` HTML directory route, expand `/sitemap.xml` to cover all indexable public routes, add `<head>` RSS/sitemap auto-discovery links and `robots.txt`, and replace direct `/rss.xml` and `/sitemap.xml` frontend link navigation with the CMS-configurable modern RSS subscribe popover and `/sitemap` routing.
- `content-model`: Extend the `site_settings` Payload global with an optional `rssPopover` group (`title`, `description`, `feedUrl`, `readerLinks[]`, `footerText`, `learnMoreLabel`, `learnMoreUrl`) so RSS popover copy and links are editable in Payload CMS.
- `live-preview`: Maintain Astro/Vue preview parity in `Footer.vue` and `Document.vue` so RSS triggers invoke the shared `#rss-popover` and footer sitemap links route to `/sitemap`.
- `cache-revalidation`: Register `/sitemap` as a cacheable page declaring `PAGE_CACHE` with `posts` and `site-settings` cache tags so it purges automatically when posts or site settings change.

## Impact

- **Affected CMS code (`cms/`)**:
  - `cms/src/globals/SiteSettings.ts` (add `rssPopover` group) and regenerate gitignored `cms/src/payload-types.ts` via `pnpm --dir cms generate:types`.
- **Affected frontend code (`web/`)**:
  - Types & helpers: `web/src/types/payload.ts`, `web/src/lib/footerLinks.ts`.
  - Layout & shared components: `web/src/layouts/Base.astro`, new `web/src/components/shared/RssPopover.astro`, `web/src/components/shared/Footer.astro`, `web/src/components/article/Document.astro`.
  - Pages & static assets: new `web/src/pages/sitemap.astro`, `web/src/pages/sitemap.xml.ts`, new `web/public/robots.txt`.
  - Vue live-preview island: `web/src/islands/preview/Footer.vue`, `web/src/islands/preview/Document.vue`.
  - Stylesheets: new `web/src/styles/_sitemap.scss`, new `web/src/styles/_rss-popover.scss`, `web/src/styles/_layout.scss`, `web/src/styles/_footer.scss`, `web/src/styles/_article-detail.scss`, `web/src/styles/_responsive.scss`, `web/src/styles/global.scss`.
- **Documentation (`SPEC.md`)**: Requires updates in the same change to `§1 Purpose`, `§4.3 Globals`, `§5.2 Routes`, `§5.3 Rendering components`, `§5.4 Live-preview island (Vue)`, `§5.5 Data layer`, and `§5.6 Styling`.
- **No changes to**: CMS `posts`/`media`/`users` collections or hooks (`cms/src/hooks/`), `/blog-api/*` endpoints, cache tag names (`web/src/lib/cache.ts`, `cms/src/hooks/revalidateSite.ts`), single-origin proxy routing (`web/astro.config.mjs`, `Caddyfile`), or environment variables.

## Out of Scope

- Manual edits to stored MongoDB `site_settings` documents (frontend defaults apply until customized in `/admin`).
- Client-side XSLT stylesheets (`*.xsl`) or HTTP `Accept`-header content negotiation on `/rss.xml` or `/sitemap.xml`.
- Adding Atom (`/atom.xml`) or JSON Feed (`/feed.json`) formats, or email newsletter subscription forms.
- Changes to `/rss.xml` feed payload format or CMS failure-degradation behavior on `/rss.xml` and `/sitemap.xml`.
