# Spec Delta

## MODIFIED Requirements

### Requirement: Public routes and article metadata
The Astro site MUST serve `/`, `/articles`, `/articles/<slug>`, `/about`, `/rss.xml`, `/sitemap.xml`, and `/404` using the full published CMS post set (without truncating at Payload's 10-post default), with client-side filtering on `/articles` and a rendered Table of Contents, clickable tag pills, author card, up to 3 tag-ranked related posts, and previous/next links on `/articles/<slug>`.

#### Scenario: Visitor loads an article detail page
- **WHEN** a visitor requests `/articles/<slug>` for a published post
- **THEN** Astro fetches all published posts ordered by `-publishedDate` at `depth: 1` and renders the post content in a readable prose column, a Table of Contents extracted from `richText` and `ckRichText` headings, all post tags as links to `/articles?tag=<tag>`, previous/next links, and top 3 related posts by case-insensitive shared tags

#### Scenario: Archive, feeds, and article lookup include posts beyond the first ten
- **WHEN** more than 10 published posts exist in Payload CMS and a visitor requests `/articles`, `/rss.xml`, `/sitemap.xml`, or `/articles/<older-slug>`
- **THEN** the response includes all published posts rather than truncating at 10, and `/articles/<older-slug>` resolves with HTTP 200 and accurate previous/next neighbors

#### Scenario: Visitor requests an unknown or unpublished article slug
- **WHEN** a visitor requests `/articles/<slug>` for a missing or draft post
- **THEN** Astro returns HTTP 404 and sets `Astro.cache.set(false)` so the 404 response is not cached

### Requirement: Safe HTML and block rendering
The frontend MUST render `richText` through `SlateRenderer.astro`, sanitize `ckRichText` HTML with DOMPurify via `web/src/lib/ckHtml.ts` (wrapping tables in `.article-prose__table-scroll` and assigning deduplicated heading IDs post-sanitization), highlight `codeBlock` with `highlight.js/lib/common` with clean top alignment and inline copy confirmation, and render `twoColumnImage` images and muted autoplaying looping `video/webm` assets.

#### Scenario: CKEditor block contains untrusted markup
- **WHEN** a post includes a `ckRichText` block containing disallowed tags, scripts, or untrusted attributes
- **THEN** `web/src/lib/ckHtml.ts` strips disallowed tags and attributes via DOMPurify before rendering, wraps tables in keyboard-focusable scroll regions, and assigns deduplicated heading IDs after sanitization

#### Scenario: Visitor copies a code block
- **WHEN** a visitor activates the copy control on a rendered code block
- **THEN** the code content is copied to the clipboard, the control provides an accessible hit target of at least 36px with inline visual confirmation, and the block renders without an unintended blank gap above line 1

#### Scenario: Two-column block has only a left asset
- **WHEN** a `twoColumnImage` block omits `rightImage`
- **THEN** the left asset spans the full content width

## ADDED Requirements

### Requirement: Deduplicated home feed and per-card scroll reveal
The home page SHALL display the newest published post in the hero and up to six distinct subsequent posts in the recent articles grid (omitting the recent articles section when fewer than two posts exist so the hero post is never duplicated), and SHALL reveal each article card individually near the viewport without hiding the entire grid behind a tall container threshold.

#### Scenario: Home page renders with two or more published posts
- **WHEN** a visitor loads `/` and at least two published posts exist
- **THEN** the hero displays the newest post and the recent articles grid starts at the second newest post without repeating the hero post

#### Scenario: Visitor scrolls to the recent articles grid on desktop or mobile
- **WHEN** an article card approaches or enters the viewport on `/`
- **THEN** that card becomes visible without waiting for 15% of the full grid container to enter the viewport

### Requirement: Rendered Table of Contents and fixed-header anchor offset
Article pages with headings MUST render a Table of Contents titled "Table of Contents" as a sticky sidebar on wide desktop viewports and a collapsible disclosure on smaller screens, highlight the active section during scrolling, and offset anchor navigation so headings remain visible below the fixed site header.

#### Scenario: Visitor jumps to a section heading from the Table of Contents
- **WHEN** a visitor activates a Table of Contents link on `/articles/<slug>`
- **THEN** the browser scrolls to the matching heading ID with sufficient top offset to clear the fixed navigation bar

#### Scenario: Post has no headings
- **WHEN** a visitor loads an article containing no headings across its `richText` and `ckRichText` blocks
- **THEN** the page omits the empty Table of Contents rail and centers the reading column cleanly

### Requirement: URL-synced archive filtering and topic discovery
The `/articles` archive MUST synchronize search query, selected topic tag, and sort order with URL query parameters (`q`, `tag`, `sort`), provide clickable topic chips alongside search and sort controls, display a grammatically pluralized article count, and hide or disable the reset control when all filters are at their defaults.

#### Scenario: Visitor arrives via a tag link from an article
- **WHEN** a visitor clicks a tag pill linking to `/articles?tag=<tag>`
- **THEN** `/articles` initializes with that topic filter active, updates the visible article list and count, and preserves the filter state in browser history

#### Scenario: Archive displays a single matching post with default filters cleared
- **WHEN** filtering on `/articles` matches exactly one post
- **THEN** the result counter reads `1 article` and the reset control is visible; when reset is activated, all filters return to defaults, query parameters clear, and the reset control is hidden or disabled

### Requirement: Dark mode surface and contrast integrity
Dark mode MUST maintain readable foreground-to-background contrast across all sections and prose elements, keeping the home About section on a dark elevated surface rather than inverting it to a bright light band, rendering prose `<pre>` code blocks on a dedicated dark code surface, and keeping the author avatar and search controls legible in dark theme.

#### Scenario: Visitor switches to dark mode on the home page
- **WHEN** dark mode is active on `/`
- **THEN** the About blurb section renders on a dark elevated surface consistent with the surrounding dark theme rather than an inverted light cream background

#### Scenario: Visitor reads an article with prose code and author card in dark mode
- **WHEN** dark mode is active on `/articles/<slug>`
- **THEN** prose `<pre>` blocks render light text on a dedicated dark code surface and the author initials avatar renders with legible contrast

### Requirement: Media placeholders and broken-image fallbacks
Cards, list items, and article heroes without a featured image MUST render a designed typographic or tag placeholder rather than an empty grey box, and featured images that fail to load at runtime MUST fall back cleanly without displaying raw broken-image browser artifacts.

#### Scenario: Post has no featured image
- **WHEN** a published post without a featured image renders on `/`, `/articles`, or `/articles/<slug>`
- **THEN** the media container displays structured fallback content (such as primary tag or title typography) instead of a blank box

#### Scenario: Featured image returns an HTTP error
- **WHEN** a featured image URL fails to load in the browser
- **THEN** the broken `<img>` element is replaced or hidden in favor of the designed placeholder fallback

### Requirement: Accessible navigation, theme controls, and reduced motion
The mobile navigation overlay MUST support closing via `Escape`, trapping focus while open, and restoring focus to the menu toggle on close; the theme toggle MUST expose its state via `aria-pressed` and avoid conflicting with standard browser shortcuts; reduced-motion preferences MUST disable reveal animations and smooth-scroll interception; and responsive CSS breakpoints MUST cascade in strictly descending width order.

#### Scenario: Keyboard user opens and dismisses the mobile menu
- **WHEN** a user opens the mobile navigation overlay and presses `Escape`
- **THEN** the overlay closes, `aria-expanded` returns to `false`, and keyboard focus returns to the mobile menu toggle button

#### Scenario: Visitor enables reduced motion
- **WHEN** the browser reports `prefers-reduced-motion: reduce`
- **THEN** reveal elements render immediately without motion transitions and smooth-scroll wheel interception is not initialized

#### Scenario: Visitor toggles dark mode
- **WHEN** a user activates the theme toggle button
- **THEN** the button updates `aria-pressed` and its accessible label to reflect the active dark-mode state

### Requirement: Footer RSS discoverability
The site footer's default fallback links MUST include a direct link to `/rss.xml` alongside existing links so visitors can discover the RSS feed from every page.

#### Scenario: Site settings define no custom footer links
- **WHEN** a visitor views the footer on any public page and the CMS provides no custom `footerLinks`
- **THEN** the footer displays an `RSS` link pointing to `/rss.xml`
