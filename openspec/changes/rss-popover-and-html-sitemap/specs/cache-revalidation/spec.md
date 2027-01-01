# Spec Delta

## MODIFIED Requirements

### Requirement: Tag-based in-memory page caching
The Astro frontend MUST configure `memoryCache({ max: 200 })`, set `PAGE_CACHE` (`maxAge: 300`, `swr: 3600`) with explicit tags on every cacheable route, and expose `x-astro-cache: HIT|MISS` on cached responses.

#### Scenario: Cacheable routes declare matching tags
- **WHEN** Astro renders `/`, `/articles`, `/articles/<slug>`, `/about`, `/sitemap`, `/rss.xml`, or `/sitemap.xml`
- **THEN** the route calls `Astro.cache.set` with the documented tags (`posts`, `site-settings`, `about`, and `post:<slug>` as applicable; `/sitemap` declares `posts` and `site-settings`)

#### Scenario: Literal cache tags stay synchronized across services
- **WHEN** a cache tag is added or renamed
- **THEN** `web/src/lib/cache.ts`, `cms/src/hooks/revalidateSite.ts`, and every route using that tag MUST use the exact same tag string
