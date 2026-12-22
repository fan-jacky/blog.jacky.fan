import DOMPurify from 'isomorphic-dompurify'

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

/**
 * Sanitizes CKEditor HTML and wraps each table in a keyboard-focusable
 * horizontal scroll region after sanitization so untrusted input cannot inject
 * arbitrary ARIA or tabindex attributes.
 */
export function sanitizeCkHtml(html: string): string {
  if (!html) return ''

  const body = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS,
    KEEP_CONTENT: true,
    RETURN_DOM: true,
  })

  if (!body || !isHtmlElement(body) || !body.ownerDocument) {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      FORBID_TAGS,
      KEEP_CONTENT: true,
    })
  }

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
