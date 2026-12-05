import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { buildConfig } from 'payload'
import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { slateEditor } from '@payloadcms/richtext-slate'
import Posts from './collections/Posts'
import Media from './collections/Media'
import Users from './collections/Users'
import About from './globals/About'
import SiteSettings from './globals/SiteSettings'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

function parseAllowedOrigins(...values: Array<string | undefined>) {
  return values
    .flatMap((value) => (value || '').split(','))
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index)
}

const allowedOrigins = parseAllowedOrigins(
  process.env.PAYLOAD_PUBLIC_SITE_URL,
  process.env.PAYLOAD_PUBLIC_SITE_URLS,
  process.env.PAYLOAD_PUBLIC_SERVER_URL,
)

// `next build` (and Payload's codegen tasks) evaluate this config before any
// runtime secret exists — the Docker builder stage supplies a placeholder, and
// the real secret is injected by Compose at run time.
const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build'

function requireSecret(): string {
  const secret = process.env.PAYLOAD_SECRET || ''

  if (!isBuildPhase && secret.length < 32) {
    throw new Error(
      'PAYLOAD_SECRET must be set to a random string of at least 32 characters. ' +
        'An empty or short secret makes admin sessions and JWTs forgeable.',
    )
  }

  return secret
}

const isProduction = process.env.NODE_ENV === 'production'

// Local development is proxied from :4100 (astro dev) to :4101 (next dev) and
// the browser keeps sending the :4100 Origin, so both are trusted there.
const devOrigins = isProduction ? [] : ['http://localhost:4100', 'http://localhost:4101']

const trustedOrigins = Array.from(new Set([...allowedOrigins, ...devOrigins]))

export default buildConfig({
  secret: requireSecret(),
  serverURL: process.env.PAYLOAD_PUBLIC_SERVER_URL || '',
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: '— Blog CMS',
      icons: {
        icon: '/favicon.ico',
      },
      openGraph: {
        images: [{ url: '/og-image.jpg' }],
      },
    },
  },
  editor: slateEditor({
    admin: {
      elements: [
        'blockquote',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'indent',
        'li',
        'link',
        'ol',
        'relationship',
        'textAlign',
        'ul',
        'upload',
      ],
    },
  }),
  collections: [Posts, Media, Users],
  globals: [About, SiteSettings],
  db: mongooseAdapter({
    url: process.env.DATABASE_URI || 'mongodb://localhost:27017/blog-cms',
  }),
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  // The site talks to Payload over REST only (web/src/lib/payload.ts). GraphQL
  // would add an unauthenticated, introspectable query surface — including a
  // `draft` argument that bypasses the REST-only draft guard — so it is off.
  graphQL: {
    disable: true,
  },
  cors: trustedOrigins,
  csrf: trustedOrigins,
  upload: {
    limits: {
      fileSize: 10000000, // 10 MB
    },
  },
})
