# Spec Delta

## MODIFIED Requirements

### Requirement: Public routes and article metadata
The Astro site MUST serve `/`, `/articles`, `/articles/<slug>`, `/about`, `/sitemap`, `/rss.xml`, `/sitemap.xml`, `/robots.txt`, and `/404` using published CMS content, with client-side filtering on `/articles` and table of contents, author card, up to 3 tag-ranked related posts, and previous/next links on `/articles/<slug>`.

#### Scenario: Visitor loads an article detail page
- **WHEN** a visitor requests `/articles/<slug>` for a published post
- **THEN** Astro fetches published posts ordered by `-publishedDate` at `depth: 1` and renders the post content, static TOC from `richText` headings, previous/next links, and top 3 related posts by case-insensitive shared tags

#### Scenario: Visitor requests an unknown or unpublished article slug
- **WHEN** a visitor requests `/articles/<slug>` for a missing or draft post
- **THEN** Astro returns HTTP 404 and sets `Astro.cache.set(false)` so the 404 response is not cached

## ADDED Requirements

### Requirement: RSS subscribe popover interaction
Frontend RSS controls—including footer links resolving to `/rss.xml` and the article author card RSS control—MUST open an interactive subscribe popover with smooth top-layer entry/exit transitions instead of navigating directly to raw XML, rendering CMS-configurable copy, feed URL, quick-open links, and learn-more link from `SiteSettings.rssPopover` (with safe URL validation and built-in defaults), one-click copy confirmation, and Escape/outside-click light-dismiss.

#### Scenario: Visitor activates RSS from the footer or article author card
- **WHEN** a visitor clicks or activates via keyboard the RSS control in the site footer (whether from CMS `SiteSettings.footerLinks` or fallback links) or in an article's author card
- **THEN** the page stays on the current route and opens the subscribe popover anchored near the trigger (or cleanly centered/sheet-positioned when anchor positioning is unavailable) without navigating to `/rss.xml`

#### Scenario: Visitor copies the RSS feed URL from the popover
- **WHEN** a visitor activates the Copy button inside the RSS popover
- **THEN** `https://blog.jacky.fan/rss.xml` is copied to the clipboard and the button displays immediate inline confirmation feedback before resetting

#### Scenario: Visitor dismisses or follows a secondary link in the popover
- **WHEN** a visitor presses `Escape`, clicks outside the popover, or activates the popover's close control
- **THEN** the popover closes cleanly and returns focus appropriately; when a visitor activates a reader shortcut, the About Feeds link, or the raw XML link, the destination opens in a new tab with `rel="noopener noreferrer"`

#### Scenario: Popover respects dark mode and reduced-motion preferences
- **WHEN** dark mode or `prefers-reduced-motion: reduce` is active and the visitor opens the RSS popover
- **THEN** the popover renders with theme-appropriate contrast tokens and disables entry/exit motion transitions when reduced motion is preferred

#### Scenario: Popover reflects CMS SiteSettings configuration with safe URL validation
- **WHEN** an editor customizes `SiteSettings.rssPopover` (heading, description, feed URL, quick-open links, or learn-more link) in Payload CMS
- **THEN** the RSS popover renders the configured copy and sanitized `http(s)` or site-relative links on public pages after revalidation, falling back to default copy and links when fields are omitted

### Requirement: Human-readable HTML sitemap page
The Astro site MUST serve an editorial HTML sitemap at `/sitemap` presenting core site pages (`/`, `/articles`, `/about`) in an uncluttered stacked list, topics extracted from all published posts with post counts linking to `/articles?tag=<tag>`, all published articles grouped chronologically by publication year, and a human-friendly RSS callout triggering `#rss-popover` (without exposing a raw XML sitemap button in the human UI).

#### Scenario: Visitor loads the HTML sitemap page
- **WHEN** a visitor requests `/sitemap` while Payload CMS is reachable
- **THEN** Astro fetches all published posts without truncating at Payload's 10-post default and renders stacked core pages, sorted topics with counts, published articles grouped newest-year first, and a "Follow via RSS" callout that opens `#rss-popover`

#### Scenario: Footer Sitemap link routes humans to `/sitemap`
- **WHEN** a visitor activates the `Sitemap` link in the site footer—whether rendered from default fallback links or from CMS `SiteSettings.footerLinks` configured with `/sitemap.xml`
- **THEN** the browser navigates to `/sitemap` instead of `/sitemap.xml`

#### Scenario: CMS is unreachable during HTML sitemap render
- **WHEN** a visitor requests `/sitemap` while Payload CMS cannot be reached
- **THEN** the page throws an error instead of caching an empty sitemap page

### Requirement: Machine-readable feed and crawler discovery
Every public HTML page MUST expose `<link rel="alternate" type="application/rss+xml" href="/rss.xml">` and `<link rel="sitemap" type="application/xml" href="/sitemap.xml">` in `<head>`, `/sitemap.xml` MUST list all indexable public HTML routes (`/`, `/articles`, `/about`, `/sitemap`) plus all published `/articles/<slug>` URLs, and `/robots.txt` MUST declare the sitemap URL while disallowing admin and internal paths.

#### Scenario: Feed reader or browser inspects document metadata
- **WHEN** a client fetches any public HTML page rendered with `Base.astro`
- **THEN** `<head>` includes both the RSS auto-discovery `<link rel="alternate" type="application/rss+xml">` and the sitemap `<link rel="sitemap" type="application/xml">`

#### Scenario: Search engine crawler fetches `/robots.txt` and `/sitemap.xml`
- **WHEN** a crawler requests `/robots.txt` and `/sitemap.xml`
- **THEN** `/robots.txt` allows public crawling, disallows `/admin/`, `/api/`, `/preview/`, `/cms-preview/`, and `/blog-api/`, and advertises `Sitemap: https://blog.jacky.fan/sitemap.xml`, while `/sitemap.xml` returns valid XML listing `/`, `/articles`, `/about`, `/sitemap`, and every published `/articles/<slug>` URL
