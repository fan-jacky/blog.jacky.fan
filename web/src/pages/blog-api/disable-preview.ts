import type { APIRoute } from 'astro'
import { PREVIEW_AUTH_COOKIE, PREVIEW_FLAG_COOKIE } from '@/lib/previewToken'

export const prerender = false

export const GET: APIRoute = async ({ cookies, redirect }) => {
  cookies.delete(PREVIEW_FLAG_COOKIE, { path: '/' })
  cookies.delete(PREVIEW_AUTH_COOKIE, { path: '/' })
  return redirect('/', 302)
}
