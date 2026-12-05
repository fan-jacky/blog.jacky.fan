import type { APIRoute } from 'astro'
import {
  PREVIEW_AUTH_COOKIE,
  PREVIEW_FLAG_COOKIE,
  PREVIEW_TTL_SECONDS,
  createPreviewToken,
  timingSafeEqualString,
  verifyPreviewToken,
} from '@/lib/previewToken'

export const prerender = false

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i
const SLUG_MAX_LENGTH = 200

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const GET: APIRoute = async ({ cookies, redirect, url }) => {
  const token = url.searchParams.get('token')
  const secret = url.searchParams.get('secret')
  const slug = url.searchParams.get('slug')

  const previewSecret =
    (typeof process !== 'undefined' ? process.env?.PREVIEW_SECRET : undefined) ||
    import.meta.env.PREVIEW_SECRET ||
    ''

  if (!slug || slug.length > SLUG_MAX_LENGTH || !SLUG_PATTERN.test(slug)) {
    return jsonResponse(
      { statusCode: 400, statusMessage: 'Missing or invalid slug parameter' },
      400,
    )
  }

  if (!previewSecret) {
    return jsonResponse(
      { statusCode: 401, statusMessage: 'Preview is not configured' },
      401,
    )
  }

  let authToken: string

  if (token) {
    // Preferred path: a signed grant minted by the CMS (or a previous visit).
    const grant = verifyPreviewToken(token, previewSecret)

    if (!grant || grant.slug !== slug) {
      return jsonResponse(
        { statusCode: 401, statusMessage: 'Invalid preview secret' },
        401,
      )
    }

    authToken = token
  } else if (secret) {
    // Legacy handshake: the raw secret still works, but we mint a signed grant
    // for the auth cookie so the secret itself is never stored on the client.
    if (!timingSafeEqualString(secret, previewSecret)) {
      return jsonResponse(
        { statusCode: 401, statusMessage: 'Invalid preview secret' },
        401,
      )
    }

    authToken = createPreviewToken(slug, previewSecret)
  } else {
    return jsonResponse(
      { statusCode: 401, statusMessage: 'Invalid preview secret' },
      401,
    )
  }

  const secure = process.env.NODE_ENV === 'production'

  // httpOnly is intentionally false so the PreviewBar can detect preview mode
  // on the client side. The flag carries no sensitive data; the actual grant
  // lives in the separate httpOnly auth cookie and is verified server-side.
  cookies.set(PREVIEW_FLAG_COOKIE, '1', {
    httpOnly: false,
    path: '/',
    maxAge: PREVIEW_TTL_SECONDS,
    sameSite: 'lax',
    secure,
  })

  cookies.set(PREVIEW_AUTH_COOKIE, authToken, {
    httpOnly: true,
    path: '/',
    maxAge: PREVIEW_TTL_SECONDS,
    sameSite: 'lax',
    secure,
  })

  return redirect(`/cms-preview/${slug}`, 302)
}
