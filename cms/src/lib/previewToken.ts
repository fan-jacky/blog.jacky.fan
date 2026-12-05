import { createHmac } from 'node:crypto'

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
