# Spec Delta

## MODIFIED Requirements

### Requirement: Astro and Vue preview rendering parity
The Vue live-preview island (`web/src/islands/preview/`) MUST render every supported content block, DOMPurify-sanitized `ckRichText` HTML (`web/src/lib/ckHtml.ts`), rendered Table of Contents (extracted from both `richText` and `ckRichText` headings), clickable multi-tag pills, code block formatting and inline copy feedback, media placeholders/error fallbacks, read time, media resolution, and accessible `NavBar` / `Footer` defaults identically to the Astro page components.

#### Scenario: A content block or post helper changes
- **WHEN** a block schema or post rendering helper (`web/src/lib/payloadPost.ts`) is added or modified
- **THEN** the matching Vue renderer under `web/src/islands/preview/` and `web/src/islands/preview/payloadPost.ts` MUST be updated in the same change

#### Scenario: Editor previews a draft with headings, multiple tags, code blocks, or missing featured image
- **WHEN** an authenticated editor opens `/cms-preview/<slug>` for a draft post containing `richText` or `ckRichText` headings, multiple tags, a `codeBlock`, or no featured image
- **THEN** `PreviewIsland.vue` renders the matching Table of Contents, clickable tag pills, clean-padded code block with inline copy confirmation, and designed hero placeholder matching the published Astro article layout
