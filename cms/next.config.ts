import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

/**
 * Hosts (hostname[:port]) allowed to invoke Server Actions.
 *
 * Next.js rejects an action when the `Origin` host sent by the browser differs
 * from `x-forwarded-host` / `host` (CSRF protection), answering with
 * "Invalid Server Actions request." (error code E80).
 *
 * The admin is always used through the blog's origin — http://localhost:4100/admin
 * in dev (Vite proxy) and the proxy service in production (Caddyfile) — while the
 * dev proxy rewrites `Host` to the CMS port (localhost:4101). Without an entry
 * here, every admin action (saving a document, adding a block, …) would fail.
 */
function toHost(value: string): string | undefined {
  const trimmed = value.trim()

  if (!trimmed) {
    return undefined
  }

  try {
    return new URL(trimmed.includes('://') ? trimmed : `http://${trimmed}`).host
  } catch {
    return undefined
  }
}

const allowedActionOrigins = Array.from(
  new Set(
    [
      // Local dev through the Astro proxy (web/astro.config.mjs).
      'localhost:4100',
      '127.0.0.1:4100',
      '[::1]:4100',
      // Deployed / tunnelled origins, in case the proxy rewrites the Host
      // header. Unset values simply contribute nothing.
      process.env.CMS_ALLOWED_ORIGINS,
      process.env.PAYLOAD_PUBLIC_SITE_URL,
      process.env.PAYLOAD_PUBLIC_SITE_URLS,
    ]
      .flatMap((value) => (value ?? '').split(','))
      .map(toHost)
      .filter((host): host is string => Boolean(host)),
  ),
)

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: allowedActionOrigins,
    },
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, {
  devBundleServerPackages: false,
})