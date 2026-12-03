import type { CollectionConfig } from 'payload'
import { CKRichTextBlock } from '../blocks/CKRichTextBlock'
import { CodeBlock } from '../blocks/CodeBlock'
import { RichTextBlock } from '../blocks/RichTextBlock'
import { TwoColumnImage } from '../blocks/TwoColumnImage'
import { revalidatePostAfterChange, revalidatePostAfterDelete } from '../hooks/revalidateSite'
import { createPreviewToken } from '../lib/previewToken'

function isLegacySlateContent(value: unknown): value is Array<Record<string, unknown>> {
  return Array.isArray(value) && value.some((item) => {
    if (!item || typeof item !== 'object') {
      return false
    }

    return !('blockType' in item) && ('children' in item || 'text' in item || 'type' in item)
  })
}

function normalizeContentBlocks(value: unknown) {
  if (!isLegacySlateContent(value)) {
    return value
  }

  return [
    {
      blockType: 'richText',
      body: value,
    },
  ]
}

function canManagePosts({ req }: { req: { user?: unknown } }) {
  return Boolean(req.user)
}

/**
 * `?draft=true` reads the versions collection (latest, unpublished content).
 * Anonymous clients must never be able to request that view, so the read
 * access denies the whole query instead of trying to filter versions — the
 * site's own draft preview authenticates with PAYLOAD_API_KEY and keeps full
 * access. The `status` filter otherwise mirrors the public site.
 */
function isAnonymousDraftRequest(req: { user?: unknown; query?: Record<string, unknown> }): boolean {
  if (req.user) {
    return false
  }

  const draft = req.query?.draft

  return draft === true || draft === 1 || draft === 'true' || draft === '1'
}

const Posts: CollectionConfig = {
  slug: 'posts',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'author', 'status', 'publishedDate'],
    livePreview: {
      url: ({ data, req }) => {
        if (typeof data?.slug !== 'string' || !data.slug.trim()) {
          return null
        }

        const siteURL = process.env.PAYLOAD_PUBLIC_SITE_URL || 'http://localhost:3000'
        const previewSecret = process.env.PREVIEW_SECRET || ''

        if (!previewSecret) {
          req.payload.logger.warn('Posts live preview is disabled because PREVIEW_SECRET is not configured.')
          return null
        }

        const previewURL = new URL('/blog-api/preview', siteURL)
        previewURL.searchParams.set('token', createPreviewToken(data.slug, previewSecret))
        previewURL.searchParams.set('slug', data.slug)

        return previewURL.toString()
      },
    },
    preview: (doc) => {
      if (typeof doc?.slug === 'string') {
        return `/preview/${encodeURIComponent(doc.slug)}`
      }
      return null
    },
  },
  versions: {
    drafts: {
      autosave: true,
    },
  },
  access: {
    admin: canManagePosts,
    create: canManagePosts,
    // Only a published post is public. Draft reads (`?draft=true`) are reserved
    // for authenticated clients, which is what the site's preview uses via
    // PAYLOAD_API_KEY; anonymous draft queries are denied outright.
    read: ({ req }) => {
      if (isAnonymousDraftRequest(req)) {
        return false
      }

      return req.user ? true : { status: { equals: 'published' } }
    },
    update: canManagePosts,
    delete: canManagePosts,
  },
  hooks: {
    // Purge the blog's cache when a published post changes (draft autosaves
    // are ignored inside the hooks).
    afterChange: [revalidatePostAfterChange],
    afterDelete: [revalidatePostAfterDelete],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Title',
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      label: 'Slug',
      admin: {
        position: 'sidebar',
        description: 'URL-friendly identifier (e.g. my-first-post)',
      },
    },
    {
      name: 'status',
      type: 'select',
      label: 'Status',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      defaultValue: 'draft',
      required: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'publishedDate',
      type: 'date',
      label: 'Published Date',
      admin: {
        position: 'sidebar',
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'author',
      type: 'text',
      label: 'Author',
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Excerpt / Description',
      admin: {
        description: 'A short summary shown on the article list page.',
      },
    },
    {
      name: 'tags',
      type: 'text',
      label: 'Tags',
      admin: {
        description: 'Comma-separated list of tags (e.g. Nuxt, TypeScript)',
      },
    },
    {
      name: 'content',
      type: 'blocks',
      label: 'Content',
      required: true,
      blocks: [RichTextBlock, CKRichTextBlock, CodeBlock, TwoColumnImage],
      hooks: {
        afterRead: [({ value }) => normalizeContentBlocks(value)],
        beforeValidate: [({ value }) => normalizeContentBlocks(value)],
      },
    },
    {
      name: 'featuredImage',
      type: 'upload',
      relationTo: 'media',
      label: 'Featured Image',
    },
  ],
}

export default Posts
