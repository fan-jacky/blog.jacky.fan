import { createHmac, timingSafeEqual } from 'node:crypto'

/** Non-sensitive UI flag: read by the PreviewBar island. */
export const PREVIEW_FLAG_COOKIE = 'payload-preview'
/** Signed preview grant: httpOnly, verified server-side before any draft read. */
export const PREVIEW_AUTH_COOKIE = 'payload-preview-auth'
export const PREVIEW_TTL_SECONDS = 60 * 60

function base64url(input: Buffer): string {
  return input.toString('base64url')
}

function sign(payload: string, secret: string): string {
  return base64url(createHmac('sha256', secret).update(payload).digest())
}

export function createPreviewToken(slug: string, secret: string, ttlSeconds = PREVIEW_TTL_SECONDS): string {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds
  const payload = `v1.${expires}.${base64url(Buffer.from(slug, 'utf8'))}`
  return `${payload}.${sign(payload, secret)}`
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export function verifyPreviewToken(
  token: string | undefined | null,
  secret: string,
): { slug: string; expires: number } | null {
  if (!token || !secret) return null

  const parts = token.split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') return null

  const [, expiresRaw, slugRaw, signature] = parts
  const expires = Number.parseInt(expiresRaw, 10)

  if (!Number.isFinite(expires) || expires <= Math.floor(Date.now() / 1000)) return null

  let slug: string
  try {
    slug = Buffer.from(slugRaw, 'base64url').toString('utf8')
  } catch {
    return null
  }
  if (!slug) return null

  const expected = sign(`v1.${expiresRaw}.${slugRaw}`, secret)
  if (!timingSafeEqualString(signature, expected)) return null

  return { slug, expires }
}
