# Cache revalidation

## Purpose

Cache server-rendered Astro pages in process memory by semantic tags and purge affected tags automatically when published CMS content, media, or globals change.

## Requirements

### Requirement: Tag-based in-memory page caching
The Astro frontend MUST configure `memoryCache({ max: 200 })`, set `PAGE_CACHE` (`maxAge: 300`, `swr: 3600`) with explicit tags on every cacheable route, and expose `x-astro-cache: HIT|MISS` on cached responses.

#### Scenario: Cacheable routes declare matching tags
- **WHEN** Astro renders `/`, `/articles`, `/articles/<slug>`, `/about`, `/rss.xml`, or `/sitemap.xml`
- **THEN** the route calls `Astro.cache.set` with the documented tags (`posts`, `site-settings`, `about`, and `post:<slug>` as applicable)

#### Scenario: Literal cache tags stay synchronized across services
- **WHEN** a cache tag is added or renamed
- **THEN** `web/src/lib/cache.ts`, `cms/src/hooks/revalidateSite.ts`, and every route using that tag MUST use the exact same tag string

### Requirement: Authenticated revalidation endpoint
The Astro server MUST expose `GET` and `POST /blog-api/revalidate` authenticated by `REVALIDATE_SECRET` (falling back to `PREVIEW_SECRET`) via the `x-revalidate-secret` header or `?secret=` query parameter, capping explicit tag lists at 20 tags and purging all tags when none are provided.

#### Scenario: Valid purge request invalidates specified tags
- **WHEN** Payload CMS sends `POST /blog-api/revalidate` with a valid `x-revalidate-secret` header and `{ "tags": ["posts", "post:hello"] }`
- **THEN** Astro calls `context.cache.invalidate({ tags })` and returns a success response

#### Scenario: Invalid or missing secret is rejected
- **WHEN** a caller invokes `/blog-api/revalidate` without a matching secret
- **THEN** the endpoint responds with HTTP 401 and invalidates nothing

#### Scenario: Cache provider is disabled in development
- **WHEN** `/blog-api/revalidate` receives a valid request while caching is disabled
- **THEN** the endpoint responds with `{ revalidated: false, reason: 'cache-disabled', tags }`

### Requirement: Publish-aware CMS revalidation hooks
Payload hooks in `cms/src/hooks/revalidateSite.ts` MUST POST affected tags to `SITE_INTERNAL_URL/blog-api/revalidate` (10-second timeout) on published post changes, post deletes, media changes/deletes, and global changes, while ignoring non-visible draft autosaves.

#### Scenario: Published post is saved or unpublished
- **WHEN** a post `afterChange` hook runs for a document that is or was publicly visible (`_status === 'published'` and `status === 'published'`)
- **THEN** the hook purges `posts` plus `post:<slug>` for both the current and previous slug

#### Scenario: Draft autosave does not thrash cache
- **WHEN** Payload triggers an autosave (`?autosave=true`) for a post that is not publicly visible
- **THEN** the hook skips revalidation and sends no purge request

#### Scenario: Media item or global is updated
- **WHEN** a `media` document changes or is deleted, or `about` or `site_settings` changes
- **THEN** the hook purges the corresponding tags (`posts`, `about`, `site-settings`, `media` for media; `about` for about; `site-settings` for site settings)
