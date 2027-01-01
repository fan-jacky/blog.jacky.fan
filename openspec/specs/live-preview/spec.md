# Live preview

## Purpose

Enable authenticated editors in Payload CMS to preview draft and live-edited posts inside `/cms-preview/<slug>` with full rendering parity against published Astro pages and strict draft access controls.

## Requirements

### Requirement: Signed slug-bound preview handshake
Payload CMS MUST mint an HMAC-SHA256 preview grant (`v1.<exp>.<slug>.<hmac>`) signed with `PREVIEW_SECRET`, and `/blog-api/preview` MUST verify the grant (or legacy `secret`) and slug before setting `payload-preview` and httpOnly `payload-preview-auth` cookies and redirecting to `/cms-preview/<slug>`.

#### Scenario: Editor opens preview from Payload admin
- **WHEN** the admin opens `/preview/<slug>` or `/blog-api/preview?token=<grant>&slug=<slug>` with a valid, unexpired grant
- **THEN** `/blog-api/preview` sets the `payload-preview` flag cookie and httpOnly `payload-preview-auth` grant cookie and responds with a 302 redirect to `/cms-preview/<slug>`

#### Scenario: Invalid token or slug is rejected
- **WHEN** a caller requests `/blog-api/preview` with a missing, expired, or forged token or an invalid slug
- **THEN** the endpoint responds with HTTP 401 or HTTP 400 and sets no preview cookies

#### Scenario: Editor disables preview mode
- **WHEN** a browser visits `/blog-api/disable-preview`
- **THEN** the server clears the preview cookies and redirects to `/`

### Requirement: Authenticated draft reads and uncached preview route
The `/cms-preview/<slug>` route MUST opt out of caching, emit `noindex,nofollow`, and fetch draft content only when the signed preview grant verifies and an authenticated CMS identity (`PAYLOAD_API_KEY` or the forwarded `payload-token` cookie with `Origin` and `Sec-Fetch-Site` headers) is available.

#### Scenario: Draft preview loads with valid grant and admin session
- **WHEN** an authenticated editor with a valid `payload-preview-auth` cookie visits `/cms-preview/<slug>`
- **THEN** the server fetches the draft post without caching the response and mounts the client-only Vue `PreviewIsland`

#### Scenario: Draft fetch lacks CMS authentication
- **WHEN** `/blog-api/payload-post/<slug>` receives a valid preview grant but neither `PAYLOAD_API_KEY` nor an admin `payload-token` session is present
- **THEN** the endpoint returns HTTP 403 and does not leak draft data

### Requirement: Allow-listed live-preview proxy
The `/blog-api/payload-live-preview/<path>` POST endpoint MUST require a verified signed preview grant, forward only `posts/<id>` and `globals/<slug>` to Payload CMS with `X-Payload-HTTP-Method-Override: GET`, and reject all other paths.

#### Scenario: Live preview island refreshes a post document
- **WHEN** `PreviewIsland.vue` posts to `/blog-api/payload-live-preview/posts/<id>` with a valid preview grant cookie
- **THEN** the server proxies the request to CMS `/api/posts/<id>` as a GET override and returns the upstream status and body

#### Scenario: Caller requests a disallowed CMS collection through the proxy
- **WHEN** a request targets `/blog-api/payload-live-preview/users` or `/blog-api/payload-live-preview/payload-preferences`
- **THEN** the endpoint responds with HTTP 403 without forwarding the request

### Requirement: Astro and Vue preview rendering parity
The Vue live-preview island (`web/src/islands/preview/`) MUST render every supported content block, DOMPurify-sanitized `ckRichText` HTML (`web/src/lib/ckHtml.ts`), read time, tags, media resolution, and heading TOC identically to the Astro page components.

#### Scenario: A content block or post helper changes
- **WHEN** a block schema or post rendering helper (`web/src/lib/payloadPost.ts`) is added or modified
- **THEN** the matching Vue renderer under `web/src/islands/preview/` and `web/src/islands/preview/payloadPost.ts` MUST be updated in the same change
