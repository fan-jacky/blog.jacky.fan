# Spec Delta

## MODIFIED Requirements

### Requirement: Astro and Vue preview rendering parity
The Vue live-preview island (`web/src/islands/preview/`) MUST render every supported content block, DOMPurify-sanitized `ckRichText` HTML (`web/src/lib/ckHtml.ts`), read time, tags, media resolution, heading TOC, author-card RSS popover trigger, and footer RSS popover / `/sitemap` link routing identically to the Astro page components.

#### Scenario: A content block or post helper changes
- **WHEN** a block schema or post rendering helper (`web/src/lib/payloadPost.ts`) is added or modified
- **THEN** the matching Vue renderer under `web/src/islands/preview/` and `web/src/islands/preview/payloadPost.ts` MUST be updated in the same change

#### Scenario: Editor activates RSS or Sitemap controls inside live preview
- **WHEN** an authenticated editor opens `/cms-preview/<slug>` and activates the RSS control in `Document.vue` or `Footer.vue`, or inspects the footer `Sitemap` link in `Footer.vue`
- **THEN** the RSS controls invoke the shared `#rss-popover` without navigating to raw XML, and the footer `Sitemap` link points to `/sitemap` (normalizing `/sitemap.xml` entries identically to `Footer.astro`)
