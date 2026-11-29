// @ts-check
import { defineConfig } from 'astro/config'
import node from '@astrojs/node'
import vue from '@astrojs/vue'

// Hybrid output: every page is prerendered to static HTML at build time,
// except pages/endpoints that opt out with `export const prerender = false`
// (the CMS live-preview route and its API endpoints).
//
// Single origin: the CMS admin lives under /admin on the same origin as the
// blog. In production the bundled Caddy service (`Caddyfile`) does the routing;
// in `astro dev` the Vite proxy below forwards the CMS paths to the local CMS
// (http://localhost:4101), so http://localhost:4100/admin works too.
const CMS_DEV_URL = 'http://localhost:4101'

export default defineConfig({
    site: 'https://blog.jacky.fan',
    output: 'static',
    adapter: node({ mode: 'standalone' }),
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
