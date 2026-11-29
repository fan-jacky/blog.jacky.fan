/**
 * Cache tags shared by the pages (which tag what they render) and the CMS
 * revalidation hooks (which purge on save). Keep the strings in sync with
 * `cms/src/hooks/revalidateSite.ts`.
 */
export const CACHE_TAGS = {
    /** Anything that lists or embeds posts (home, /articles, articles, rss, sitemap). */
    posts: 'posts',
    /** Nav/footer/home-about copy — rendered by NavBar and Footer on every page. */
    siteSettings: 'site-settings',
    /** The /about page body. */
    about: 'about',
    /** Uploaded media metadata (alt text, replacements). */
    media: 'media',
} as const

/** Tag for one article so a save only purges the page it changed. */
export function postTag(slug: string): string {
    return `post:${slug}`
}

/**
 * Default freshness for rendered pages. Saves purge their tags immediately, so
 * maxAge is only a safety net for changes the hooks cannot see; swr keeps
 * serving the old page while a new one renders in the background.
 */
export const PAGE_CACHE = {
    maxAge: 300,
    swr: 3600,
} as const
