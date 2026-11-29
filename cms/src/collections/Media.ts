import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CollectionConfig } from 'payload'
import { revalidateMediaAfterChange, revalidateMediaAfterDelete } from '../hooks/revalidateSite'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const Media: CollectionConfig = {
  slug: 'media',
  folders: true,
  upload: {
    staticDir: path.resolve(dirname, '../../uploads'),
    mimeTypes: ['image/*', 'video/webm'],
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
