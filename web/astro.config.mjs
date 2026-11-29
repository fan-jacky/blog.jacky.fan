// @ts-check
import { defineConfig, memoryCache } from 'astro/config'
import node from '@astrojs/node'
import vue from '@astrojs/vue'

// Server output: pages are rendered on demand from the live CMS and cached
// per route with tags (see `Astro.cache.set` in each page). A CMS save calls
// /blog-api/revalidate, which purges the affected tags, so publishing or
// editing a post shows up immediately without rebuilding or restarting.
//
// Route caching requires the in-memory provider below (@astrojs/node has no
// CDN cache). It is per-process and starts empty after a restart, which is
// fine: content is re-fetched from the CMS on the first request.
//
// Single origin: the CMS admin lives under /admin on the same origin as the
// blog. In production the bundled Caddy service (`Caddyfile`) does the routing;
// in `astro dev` the Vite proxy below forwards the CMS paths to the local CMS
// (http://localhost:4101), so http://localhost:4100/admin works too.
const CMS_DEV_URL = 'http://localhost:4101'

export default defineConfig({
    site: 'https://blog.jacky.fan',
    output: 'server',
    adapter: node({ mode: 'standalone' }),
    // Astro 7 defaults to JSX whitespace rules, which strips the space between
    // inline elements. Keep the HTML-aware behaviour this blog was built with.
    compressHTML: true,
    cache: {
        provider: memoryCache({ max: 200 }),
    },
    integrations: [vue()],
    server: {
        port: 4100,
    },
    vite: {
        server: {
            proxy: {
                // Payload admin UI and its Next.js assets.
                '/admin': { target: CMS_DEV_URL, changeOrigin: true },
                '/_next': { target: CMS_DEV_URL, changeOrigin: true, ws: true },
                // Payload REST API, media files and auth endpoints.
                '/api': { target: CMS_DEV_URL, changeOrigin: true },
                // CMS -> site preview handshake (the admin Preview button).
                '/preview': { target: CMS_DEV_URL, changeOrigin: true },
                // Next.js dev endpoints (stack trace frames, dev overlay font).
                '/__nextjs': { target: CMS_DEV_URL, changeOrigin: true },
            },
        },
    },
})
