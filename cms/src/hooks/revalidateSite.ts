import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  GlobalAfterChangeHook,
} from 'payload'

/**
 * Purge the blog's route cache after content changes.
 *
 * The Astro site renders pages on demand and caches them by tag (see
 * `web/src/lib/cache.ts` — keep the tag strings below in sync). This module
 * calls `POST /blog-api/revalidate` on the blog whenever a post, media item or
 * global is saved or deleted, so visitors see the new content immediately.
 *
 * Auth uses REVALIDATE_SECRET (falls back to PREVIEW_SECRET), sent in the
 * `x-revalidate-secret` header so the secret never appears in access logs or
 * URLs. The request goes to SITE_INTERNAL_URL when set, because
 * PAYLOAD_PUBLIC_SITE_URL is the public origin, which may not be reachable from
 * inside the CMS container.
 */

const TAG_POSTS = 'posts'
const TAG_SITE_SETTINGS = 'site-settings'
const TAG_ABOUT = 'about'
const TAG_MEDIA = 'media'

function siteBaseUrl(): string {
  const url = process.env.SITE_INTERNAL_URL || process.env.PAYLOAD_PUBLIC_SITE_URL || 'http://localhost:4100'
  return url.replace(/\/+$/, '')
}

function revalidateSecret(): string {
  return process.env.REVALIDATE_SECRET || process.env.PREVIEW_SECRET || ''
}

type Logger = {
  warn: (message: string) => void
  error: (message: string) => void
}

export async function revalidateTags(tags: string[], logger: Logger): Promise<void> {
  const secret = revalidateSecret()

  if (!secret) {
    logger.warn(
      '[revalidate] REVALIDATE_SECRET/PREVIEW_SECRET is not set — content changes will only appear after the page cache expires.',
    )
    return
  }

  const url = `${siteBaseUrl()}/blog-api/revalidate`

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-revalidate-secret': secret,
      },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      logger.warn(`[revalidate] ${url} responded with ${response.status} ${response.statusText}`)
    }
  } catch (error) {
    logger.error(
      `[revalidate] Could not reach the blog at ${siteBaseUrl()}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

function isPubliclyVisible(doc: unknown): boolean {
  if (!doc || typeof doc !== 'object') {
    return false
  }

  const candidate = doc as { _status?: string; status?: string }

  // With drafts enabled, only a published version is served to visitors, and
  // the site additionally filters on the `status` field.
  return candidate._status === 'published' && candidate.status === 'published'
}

/**
 * The admin autosaves drafts every few seconds while typing
 * (`?autosave=true`). Those saves do not change what visitors see, so they
 * must not purge the cache.
 */
function isAutosave(req: { query?: Record<string, unknown> } | undefined): boolean {
  const value = req?.query?.autosave

  return value === true || value === 'true' || value === 1 || value === '1'
}

function postTags(doc: unknown): string[] {
  const tags = [TAG_POSTS]
  const slug = doc && typeof doc === 'object' ? (doc as { slug?: unknown }).slug : undefined

  if (typeof slug === 'string' && slug.trim()) {
    tags.push(`post:${slug.trim()}`)
  }

  return tags
}

export const revalidatePostAfterChange: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  req,
}) => {
  // Autosaved drafts (the admin saves every couple of seconds while typing)
  // do not change what visitors see.
  if (isAutosave(req) && !isPubliclyVisible(doc)) {
    return doc
  }

  // Only revalidate when the post is (or was) publicly visible, so draft-only
  // edits do not purge the cache.
  if (!isPubliclyVisible(doc) && !isPubliclyVisible(previousDoc)) {
    return doc
  }

  const tags = Array.from(new Set([...postTags(doc), ...postTags(previousDoc)]))

  await revalidateTags(tags, req.payload.logger)

  return doc
}

export const revalidatePostAfterDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  // A post deleted while it has an unpublished draft is still removed from the
  // site, so purge on every delete (the extra purge for never-published drafts
  // is harmless).
  await revalidateTags(postTags(doc), req.payload.logger)

  return doc
}

export const revalidateMediaAfterChange: CollectionAfterChangeHook = async ({ doc, req }) => {
  await revalidateTags([TAG_POSTS, TAG_ABOUT, TAG_SITE_SETTINGS, TAG_MEDIA], req.payload.logger)

  return doc
}

export const revalidateMediaAfterDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  await revalidateTags([TAG_POSTS, TAG_ABOUT, TAG_SITE_SETTINGS, TAG_MEDIA], req.payload.logger)

  return doc
}

export const revalidateSiteSettingsAfterChange: GlobalAfterChangeHook = async ({ doc, req }) => {
  await revalidateTags([TAG_SITE_SETTINGS], req.payload.logger)

  return doc
}

export const revalidateAboutAfterChange: GlobalAfterChangeHook = async ({ doc, req }) => {
  await revalidateTags([TAG_ABOUT], req.payload.logger)

  return doc
}
