import type { SiteLink } from '@/types/payload'

const SITE_HOSTS = new Set(['blog.jacky.fan'])

export type ResolvedFooterLink =
  | { kind: 'rss-popover'; label: string }
  | { kind: 'internal'; label: string; href: string }
  | { kind: 'external'; label: string; href: string }

function normalizeKnownPath(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('/')) {
    return trimmed.replace(/\/+$/, '').toLowerCase() || '/'
  }

  try {
    const parsed = new URL(trimmed)
    if (SITE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return parsed.pathname.replace(/\/+$/, '').toLowerCase() || '/'
    }
  } catch {
    return null
  }

  return null
}

export function resolveFooterLink(link: SiteLink): ResolvedFooterLink {
  const rawTarget =
    link.linkType === 'external' ? (link.externalUrl ?? '#') : (link.internalPath ?? '/')
  const knownPath = normalizeKnownPath(rawTarget)

  if (knownPath === '/rss.xml') {
    return { kind: 'rss-popover', label: link.label }
  }

  if (knownPath === '/sitemap.xml') {
    return { kind: 'internal', label: link.label, href: '/sitemap' }
  }

  if (link.linkType === 'internal') {
    return { kind: 'internal', label: link.label, href: link.internalPath ?? '/' }
  }

  return { kind: 'external', label: link.label, href: link.externalUrl ?? '#' }
}
