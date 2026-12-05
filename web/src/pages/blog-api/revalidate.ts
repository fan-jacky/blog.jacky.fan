import type { APIRoute } from 'astro'
import { timingSafeEqualString } from '@/lib/previewToken'

export const prerender = false

/**
 * Cache-tag purge endpoint for the CMS.
 *
 * The Payload hooks in `cms/src/hooks/revalidateSite.ts` call this after a
 * post, media item or global is saved/deleted, so the on-demand pages are
 * re-rendered on the next request instead of waiting for their maxAge.
 *
 * Auth: `REVALIDATE_SECRET` (falls back to `PREVIEW_SECRET` so an existing
 * deployment keeps working). Requests without the secret are rejected.
 *
 * Usage:
 *   POST /blog-api/revalidate?secret=…  {"tags": ["posts", "post:my-slug"]}
 *   GET  /blog-api/revalidate?secret=…&tag=posts
 */
const ALL_TAGS = ['posts', 'site-settings', 'about', 'media'] as const

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      // Never cache the purge response itself.
      'Cache-Control': 'no-store',
    },
  })
}

function readSecret(name: string): string {
  const fromProcess = typeof process !== 'undefined' ? process.env?.[name] : undefined
  return fromProcess || (import.meta.env as Record<string, string | undefined>)[name] || ''
}

function expectedSecret(): string {
  return readSecret('REVALIDATE_SECRET') || readSecret('PREVIEW_SECRET')
}

function normalizeTags(values: unknown[]): string[] {
  return Array.from(
    new Set(
      values
        .slice(0, 20)
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 128),
    ),
  )
}

async function handle(context: Parameters<APIRoute>[0]): Promise<Response> {
  const secret = context.url.searchParams.get('secret') ?? context.request.headers.get('x-revalidate-secret') ?? ''
  const expected = expectedSecret()

  if (!expected || !timingSafeEqualString(secret, expected)) {
    return json({ statusCode: 401, statusMessage: 'Invalid revalidation secret' }, 401)
  }

  const requested: unknown[] = [...context.url.searchParams.getAll('tag')]

  if (context.request.method === 'POST') {
    const body = await context.request.json().catch(() => null)

    if (body && typeof body === 'object' && Array.isArray((body as { tags?: unknown }).tags)) {
      requested.push(...((body as { tags: unknown[] }).tags))
    }
  }

  const tags = normalizeTags(requested.length > 0 ? requested : [...ALL_TAGS])

  if (!context.cache.enabled) {
    // Development, or a deployment without a cache provider: nothing is
    // cached, so pages already render fresh from the CMS.
    return json({ revalidated: false, reason: 'cache-disabled', tags })
  }

  await context.cache.invalidate({ tags })

  return json({ revalidated: true, tags })
}

export const GET: APIRoute = handle
export const POST: APIRoute = handle
