import type { APIRoute } from 'astro'
import { PayloadRequestError, fetchPayloadPostBySlug, isPayloadPreviewRequest } from '@/lib/payload'

export const prerender = false

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const GET: APIRoute = async ({ request, params }) => {
  const slug = params['slug']

  if (!slug) {
    return jsonResponse(
      { statusCode: 400, statusMessage: 'Missing slug parameter' },
      400,
    )
  }

  try {
    // Draft content is only served when a signed preview grant is present.
    // The grant is HMAC-signed and slug-bound; /blog-api/preview issues it
    // after the secret handshake.
    const draft = isPayloadPreviewRequest(request, slug)
    const post = await fetchPayloadPostBySlug(slug, { draft, request })

    if (!post) {
      return jsonResponse(
        { statusCode: 404, statusMessage: 'Post not found in CMS' },
        404,
      )
    }

    return jsonResponse(post)
  } catch (error: unknown) {
    // A valid grant without an admin session (or PAYLOAD_API_KEY) is a 403 from
    // the CMS, not an internal error: drafts are never served anonymously.
    if (error instanceof PayloadRequestError && (error.status === 401 || error.status === 403)) {
      return jsonResponse(
        {
          statusCode: 403,
          statusMessage: 'Draft preview requires an admin session or PAYLOAD_API_KEY',
        },
        403,
      )
    }

    const err = error as { statusCode?: number; statusMessage?: string; message?: string }
    if (err?.statusCode === 404) {
      return jsonResponse(
        { statusCode: 404, statusMessage: 'Post not found in CMS' },
        404,
      )
    }
    console.error('[payload-post] Failed to fetch from CMS:', err?.message ?? err)
    return jsonResponse(
      {
        statusCode: 500,
        statusMessage: 'Failed to fetch post from CMS',
        message: err?.message ?? 'Failed to fetch post from CMS',
      },
      500,
    )
  }
}
