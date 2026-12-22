import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CollectionConfig } from 'payload'
import { revalidateMediaAfterChange, revalidateMediaAfterDelete } from '../hooks/revalidateSite'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const SVG_UPLOAD_CSP = "sandbox; default-src 'none'; style-src 'unsafe-inline'"

function isSvgContentType(contentType: string | null): boolean {
  return contentType?.split(';', 1)[0]?.trim().toLowerCase() === 'image/svg+xml'
}

const Media: CollectionConfig = {
  slug: 'media',
  folders: true,
  upload: {
    staticDir: path.resolve(dirname, '../../uploads'),
    // Explicit media allow-list: Payload validates uploaded SVG XML to reject
    // active content, and modifyResponseHeaders sandboxes served SVG responses
    // so opening one directly on the site origin cannot execute script.
    mimeTypes: [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/avif',
      'image/gif',
      'image/svg+xml',
      'video/webm',
    ],
    modifyResponseHeaders: ({ headers }) => {
      if (isSvgContentType(headers.get('content-type'))) {
        headers.set('Content-Security-Policy', SVG_UPLOAD_CSP)
        headers.set('X-Content-Type-Options', 'nosniff')
      }
      return headers
    },
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'center',
      },
      {
        name: 'card',
        width: 768,
        height: 576,
        position: 'center',
      },
    ],
  },
  access: {
    read: () => true,
  },
  hooks: {
    // Featured images/alt text are rendered by posts, the home page and About.
    afterChange: [revalidateMediaAfterChange],
    afterDelete: [revalidateMediaAfterDelete],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      label: 'Alt Text',
      admin: {
        description: 'Describe the image for accessibility and SEO.',
      },
    },
  ],
}

export default Media
