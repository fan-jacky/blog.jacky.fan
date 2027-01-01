import DOMPurify from 'isomorphic-dompurify'
import type { PayloadTocLink } from '@/types/payload'

const ALLOWED_TAGS = [
  // text & structure
  'p', 'br', 'hr', 'span', 'div',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'code', 'mark', 'small',
  'blockquote', 'pre',
  'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'figure', 'figcaption',
  'a', 'img',
]

const ALLOWED_ATTR = [
  'href', 'src', 'srcset', 'alt', 'title', 'target', 'rel',
  'colspan', 'rowspan', 'width', 'height', 'class', 'style',
]

const FORBID_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'form']

function isHtmlElement(node: Node): node is HTMLElement {
  return node.nodeType === 1 && 'innerHTML' in node && 'querySelectorAll' in node
}

export function createHeadingId(text: string, duplicates: Map<string, number>): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-') || 'section'

  const count = duplicates.get(base) ?? 0
  duplicates.set(base, count + 1)

  return count === 0 ? base : `${base}-${count + 1}`
}

function sanitizeCkDom(html: string): HTMLElement | null {
  if (!html) return null

  const body = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS,
    KEEP_CONTENT: true,
    RETURN_DOM: true,
  })

  if (!body || !isHtmlElement(body) || !body.ownerDocument) {
    return null
  }

  return body
}

/**
 * Extracts Table of Contents entries from sanitized CKEditor HTML using the
 * same post-sanitization heading traversal and ID deduplication as sanitizeCkHtml.
 */
export function extractCkHtmlHeadings(
  html: string,
  headingIds: Map<string, number> = new Map(),
): PayloadTocLink[] {
  const body = sanitizeCkDom(html)
  if (!body) return []

  const links: PayloadTocLink[] = []
  const headings = Array.from(body.querySelectorAll('h1, h2, h3, h4, h5, h6'))

  headings.forEach((heading) => {
    const text = heading.textContent?.trim().replace(/\s+/g, ' ') ?? ''
    if (!text) return

    const depth = Number.parseInt(heading.tagName.slice(1), 10)
    links.push({
      id: createHeadingId(text, headingIds),
      text,
      depth,
    })
  })

  return links
}

/**
 * Sanitizes CKEditor HTML, assigns deterministic deduplicated IDs to headings
 * after sanitization (keeping `id` out of ALLOWED_ATTR), and wraps each table
 * in a keyboard-focusable horizontal scroll region so untrusted input cannot
 * inject arbitrary IDs, ARIA, or tabindex attributes.
 */
export function sanitizeCkHtml(
  html: string,
  headingIds: Map<string, number> = new Map(),
): string {
  if (!html) return ''

  const body = sanitizeCkDom(html)

  if (!body || !body.ownerDocument) {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      FORBID_TAGS,
      KEEP_CONTENT: true,
    })
  }

  const headings = Array.from(body.querySelectorAll('h1, h2, h3, h4, h5, h6'))
  headings.forEach((heading) => {
    const text = heading.textContent?.trim().replace(/\s+/g, ' ') ?? ''
    if (!text) return

    heading.setAttribute('id', createHeadingId(text, headingIds))
  })

  const doc = body.ownerDocument
  const tables = Array.from(body.querySelectorAll('table'))

  tables.forEach((table) => {
    const parent = table.parentElement
    if (!parent) return

    const hasScrollWrapper = parent.classList.contains('article-prose__table-scroll')
    const scrollRegion = hasScrollWrapper ? parent : doc.createElement('div')

    if (!hasScrollWrapper) {
      scrollRegion.className = 'article-prose__table-scroll'
    }

    scrollRegion.setAttribute('tabindex', '0')
    scrollRegion.setAttribute('role', 'region')

    const wrapperParent = hasScrollWrapper ? parent.parentElement : parent
    const figure = parent.matches('figure.table')
      ? parent
      : wrapperParent?.matches('figure.table')
        ? wrapperParent
        : null
    const caption =
      table.querySelector(':scope > caption') ??
      figure?.querySelector(':scope > figcaption') ??
      null
    const captionText = caption?.textContent?.trim().replace(/\s+/g, ' ')

    scrollRegion.setAttribute('aria-label', captionText || 'Data table')

    if (!hasScrollWrapper) {
      parent.insertBefore(scrollRegion, table)
      scrollRegion.appendChild(table)
    }
  })

  return body.innerHTML
}
