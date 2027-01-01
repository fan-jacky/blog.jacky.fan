# Public site

## Purpose

Render the public Astro 7 blog pages, feeds, and read-only blog API endpoints on demand from Payload CMS without requiring a CMS connection at build time.

## Requirements

### Requirement: On-demand server rendering and decoupled build
The Astro frontend MUST run with `output: 'server'` using `@astrojs/node` and MUST NOT fetch from Payload CMS during `pnpm --dir web build`.

#### Scenario: Production build runs without a CMS
- **WHEN** `pnpm --dir web build` executes with no CMS or MongoDB running
- **THEN** the build completes without network calls to Payload CMS

### Requirement: Public routes and article metadata
The Astro site MUST serve `/`, `/articles`, `/articles/<slug>`, `/about`, `/rss.xml`, `/sitemap.xml`, and `/404` using published CMS content, with client-side filtering on `/articles` and table of contents, author card, up to 3 tag-ranked related posts, and previous/next links on `/articles/<slug>`.

#### Scenario: Visitor loads an article detail page
- **WHEN** a visitor requests `/articles/<slug>` for a published post
- **THEN** Astro fetches published posts ordered by `-publishedDate` at `depth: 1` and renders the post content, static TOC from `richText` headings, previous/next links, and top 3 related posts by case-insensitive shared tags

#### Scenario: Visitor requests an unknown or unpublished article slug
- **WHEN** a visitor requests `/articles/<slug>` for a missing or draft post
- **THEN** Astro returns HTTP 404 and sets `Astro.cache.set(false)` so the 404 response is not cached

### Requirement: Safe HTML and block rendering
The frontend MUST render `richText` through `SlateRenderer.astro`, sanitize `ckRichText` HTML with DOMPurify via `web/src/lib/ckHtml.ts` (wrapping tables in `.article-prose__table-scroll`), highlight `codeBlock` with `highlight.js/lib/common`, and render `twoColumnImage` images and muted autoplaying looping `video/webm` assets.

#### Scenario: CKEditor block contains untrusted markup
- **WHEN** a post includes a `ckRichText` block containing disallowed tags or scripts
- **THEN** `web/src/lib/ckHtml.ts` strips disallowed tags and attributes via DOMPurify before rendering

#### Scenario: Two-column block has only a left asset
- **WHEN** a `twoColumnImage` block omits `rightImage`
- **THEN** the left asset spans the full content width

### Requirement: CMS failure handling
Page routes MUST throw when Payload CMS is unreachable so failed renders are never cached as empty pages, whereas `/rss.xml` and `/sitemap.xml` SHALL catch CMS errors and return valid empty documents.

#### Scenario: CMS is unreachable during page render
- **WHEN** a visitor requests `/` or `/articles` while Payload CMS cannot be reached
- **THEN** the data loader throws an error instead of returning an empty post list for caching

#### Scenario: CMS is unreachable during RSS or sitemap request
- **WHEN** a client requests `/rss.xml` or `/sitemap.xml` while Payload CMS cannot be reached
- **THEN** the endpoint returns a valid XML document with an empty post list

### Requirement: Read-only blog API endpoints
The Astro server MUST expose uncached endpoints under `/blog-api/` (`payload-posts`, `payload-post/<slug>`, `payload-about`, and `payload-site-settings`) with `prerender = false`.

#### Scenario: Client fetches published post summaries
- **WHEN** a client requests `GET /blog-api/payload-posts`
- **THEN** the server returns published post summaries including calculated `readTime` (word count divided by 250, minimum 1 minute)
