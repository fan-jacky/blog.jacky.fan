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

  tables.forEach((table, index) => {
    const parent = table.parentElement
    if (!parent || parent.classList.contains('article-prose__table-scroll')) return

    const scrollRegion = doc.createElement('div')
    scrollRegion.className = 'article-prose__table-scroll'
    scrollRegion.setAttribute('tabindex', '0')
    scrollRegion.setAttribute('role', 'region')

    const figure = parent.matches('figure.table') ? parent : null
    const caption = table.querySelector(':scope > caption') ?? figure?.querySelector(':scope > figcaption') ?? null
    const captionText = caption?.textContent?.trim()

    if (caption && captionText) {
      const slug = captionText
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)
      const captionId = caption.id || `article-table-caption-${slug || 'table'}-${index + 1}`
      caption.id = captionId
      scrollRegion.setAttribute('aria-labelledby', captionId)
    } else {
      scrollRegion.setAttribute('aria-label', 'Data table')
    }

    parent.insertBefore(scrollRegion, table)
    scrollRegion.appendChild(table)
  })

  return body.innerHTML
}
