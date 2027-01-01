import type { PayloadAbout, PayloadCollectionResponse, PayloadPost, PayloadPostSummary, PayloadSiteSettings } from '@/types/payload'
import { estimateContentBlocksReadTime } from '@/lib/payloadPost'
import { PREVIEW_AUTH_COOKIE, verifyPreviewToken } from '@/lib/previewToken'

// Server-side env access: works inside on-demand pages and server endpoints.
// Non-PUBLIC vars are read via process.env so the standalone Node runtime
// picks up runtime env (Docker) rather than only build-time values.
function serverEnv(name: string): string {
    const fromProcess = typeof process !== 'undefined' ? process.env?.[name] : undefined
    return fromProcess || (import.meta.env as Record<string, string | undefined>)[name] || ''
}

export interface PayloadConnection {
    payloadURL: string
    headers?: Record<string, string>
}

export function getPayloadConnection(): PayloadConnection {
    const payloadURL =
        serverEnv('PAYLOAD_URL') ||
        serverEnv('PUBLIC_PAYLOAD_URL') ||
        'http://localhost:4101'

    const apiKey = serverEnv('PAYLOAD_API_KEY')

    return {
        payloadURL,
        headers: apiKey ? { Authorization: `users API-Key ${apiKey}` } : undefined,
    }
}

export interface FetchPayloadPostsOptions {
    all?: boolean
    depth?: number
    draft?: boolean
    limit?: number
    onlyPublished?: boolean
    page?: number
    slug?: string
    /** Incoming browser request, used to forward the admin session for drafts. */
    request?: Request
}

/**
 * Cookies the CMS needs to authenticate a draft read: the admin's session.
 * Nothing else from the browser's cookie jar is forwarded.
 */
function forwardableCookies(request: Request): string | undefined {
    const cookieHeader = request.headers.get('cookie') ?? ''
    const pairs = cookieHeader.split(/;\s*/).filter((pair) => pair.startsWith('payload-token='))

    return pairs.length > 0 ? pairs.join('; ') : undefined
}

/**
 * Payload only accepts cookie auth when the request's origin is trusted, and
 * with no `Origin` it falls back to `Sec-Fetch-Site`. Both have to travel with
 * the forwarded cookie, or the CMS answers as an anonymous client.
 */
export function forwardedAuthHeaders(request: Request | undefined): Record<string, string> {
    if (!request) {
        return {}
    }

    const headers: Record<string, string> = {}
    const cookie = forwardableCookies(request)
    const origin = request.headers.get('origin')
    const secFetchSite = request.headers.get('sec-fetch-site')

    if (cookie) headers.cookie = cookie
    if (origin) headers.origin = origin
    if (secFetchSite) headers['sec-fetch-site'] = secFetchSite

    return headers
}

function buildPostsQuery(options: FetchPayloadPostsOptions = {}) {
    const params: Record<string, string | number> = {
        depth: options.depth ?? 0,
        draft: options.draft ? 'true' : 'false',
        sort: '-publishedDate',
    }

    if (typeof options.limit === 'number') {
        params.limit = options.limit
    }

    if (typeof options.page === 'number') {
        params.page = options.page
    }

    if (options.onlyPublished !== false) {
        params['where[status][equals]'] = 'published'
    }

    if (options.slug) {
        params['where[slug][equals]'] = options.slug
        params.limit = 1
    }

    return params
}

/** Carries the upstream status so endpoints can answer 403/404 instead of 500. */
export class PayloadRequestError extends Error {
    readonly status: number

    constructor(status: number, message: string) {
        super(message)
        this.name = 'PayloadRequestError'
        this.status = status
    }
}

async function payloadFetch<T>(path: string, params: Record<string, string | number>, headers?: Record<string, string>): Promise<T> {
    const { payloadURL, headers: authHeaders } = getPayloadConnection()

    if (!payloadURL) {
        throw new Error('CMS URL is not configured')
    }

    const url = new URL(path, payloadURL)
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, String(value))
    }

    let response: Response
    try {
        response = await fetch(url, {
            headers: { ...(authHeaders ?? {}), ...(headers ?? {}) },
        })
    } catch (error: unknown) {
        // Pages render on demand: failing here surfaces a clear 500 instead of
        // caching an empty page, and the CMS revalidation hook retries the
        // render on the next request.
        throw new Error(
            `Could not reach CMS at ${payloadURL} (${url.pathname}). ` +
            'Start the CMS or point PAYLOAD_URL at a reachable instance — pages cannot render without it.',
            { cause: error },
        )
    }

    if (!response.ok) {
        throw new PayloadRequestError(
            response.status,
            `Payload request failed: ${response.status} ${response.statusText} for ${url.pathname}`,
        )
    }

    return (await response.json()) as T
}

/**
 * Page and endpoint rendering share these functions: an unreachable CMS throws
 * (see payloadFetch) so the request fails loudly instead of caching an empty
 * page. The CMS revalidation hook re-renders on the next request once it is
 * reachable again.
 */
export async function fetchPayloadPosts(options: FetchPayloadPostsOptions = {}): Promise<PayloadPost[]> {
    const authHeaders = options.draft ? forwardedAuthHeaders(options.request) : undefined

    if (options.all && !options.slug) {
        const docs: PayloadPost[] = []
        const pageSize = options.limit ?? 100
        let page = 1

        while (true) {
            const response = await payloadFetch<PayloadCollectionResponse<PayloadPost>>(
                '/api/posts',
                buildPostsQuery({ ...options, limit: pageSize, page }),
                authHeaders,
            )

            docs.push(...response.docs)

            if (!response.hasNextPage) {
                break
            }

            const nextPage = typeof response.nextPage === 'number' && response.nextPage > page
                ? response.nextPage
                : page + 1
            page = nextPage
        }

        return docs
    }

    const response = await payloadFetch<PayloadCollectionResponse<PayloadPost>>(
        '/api/posts',
        buildPostsQuery(options),
        // Draft reads are authenticated: the CMS accepts PAYLOAD_API_KEY, or the
        // admin's own session forwarded from the preview iframe.
        authHeaders,
    )

    return response.docs
}

export async function fetchPayloadPostBySlug(
    slug: string,
    options: { draft?: boolean; request?: Request } = {},
): Promise<PayloadPost | null> {
    const isPreview = options.draft ?? false

    const [post] = await fetchPayloadPosts({
        depth: 1,
        draft: isPreview,
        onlyPublished: !isPreview,
        slug,
        request: isPreview ? options.request : undefined,
    })

    return post ?? null
}

export async function fetchPayloadAbout(): Promise<PayloadAbout> {
    return payloadFetch<PayloadAbout>('/api/globals/about', {})
}

export async function fetchPayloadSiteSettings(): Promise<PayloadSiteSettings> {
    return payloadFetch<PayloadSiteSettings>('/api/globals/site_settings', {})
}

export function toPayloadPostSummary(post: PayloadPost): PayloadPostSummary {
    return {
        id: post.id,
        title: post.title,
        slug: post.slug,
        description: post.description,
        author: post.author,
        publishedDate: post.publishedDate,
        tags: post.tags,
        readTime: estimateContentBlocksReadTime(post.content ?? []),
        status: post.status,
        featuredImage: post.featuredImage,
    }
}

/**
 * A preview request must carry a signed, unexpired grant issued by
 * `/blog-api/preview`. The old `payload-preview=1` flag was writable by any
 * visitor, which let anyone request drafts with `?draft=true`.
 *
 * When `slug` is passed, the grant must have been issued for that same slug.
 */
export function isPayloadPreviewRequest(request: Request, slug?: string): boolean {
    const secret = serverEnv('PREVIEW_SECRET')

    if (!secret) {
        return false
    }

    const cookieHeader = request.headers.get('cookie') ?? ''
    const token = cookieHeader
        .split(/;\s*/)
        .map((cookie) => cookie.split('='))
        .find(([name]) => name === PREVIEW_AUTH_COOKIE)?.[1]

    const grant = verifyPreviewToken(token ? decodeURIComponent(token) : undefined, secret)

    if (!grant) {
        return false
    }

    return slug ? grant.slug === slug : true
}
