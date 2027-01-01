# Single-origin routing

## Purpose

Serve the public Astro blog and the Payload CMS admin from one HTTP origin in both local development and production, while enforcing trusted origin checks for browser requests and Next.js Server Actions.

## Requirements

### Requirement: Path-based proxy split
The single-origin proxy (Vite in `web/astro.config.mjs` during development and Caddy in `Caddyfile` in production) MUST route CMS paths to Payload CMS and route all other paths to the Astro web server.

#### Scenario: CMS paths route to Payload CMS
- **WHEN** a browser requests `/admin`, `/admin/*`, `/_next/*`, `/api/*`, or `/preview/*` on the blog origin
- **THEN** the proxy forwards the request to the Payload CMS service

#### Scenario: Blog and blog API paths route to Astro
- **WHEN** a browser requests a public page, `/cms-preview/*`, or `/blog-api/*` on the blog origin
- **THEN** the proxy forwards the request to the Astro web server

#### Scenario: New Astro endpoints avoid CMS API namespace
- **WHEN** an Astro server endpoint is added to the frontend
- **THEN** it MUST be placed under `web/src/pages/blog-api/` so `/api/*` remains dedicated to Payload CMS

### Requirement: Same-origin media and browser API URLs
When `PUBLIC_PAYLOAD_URL` is empty, browser-facing media URLs and client CMS requests SHALL remain relative to the blog origin and MUST NOT hard-code internal CMS ports such as `:4101`.

#### Scenario: Media URL rendered in proxy mode
- **WHEN** `PUBLIC_PAYLOAD_URL` is empty and a page renders an uploaded media asset
- **THEN** the rendered asset URL is a relative `/api/...` path served through the blog origin

### Requirement: Trusted origin enforcement for CORS, CSRF, and Server Actions
Payload CMS MUST derive its CORS and CSRF origin lists from `PAYLOAD_PUBLIC_SITE_URL`, `PAYLOAD_PUBLIC_SITE_URLS`, and `PAYLOAD_PUBLIC_SERVER_URL` (plus localhost origins in development), and Next.js `serverActions.allowedOrigins` MUST include the proxied public origins.

#### Scenario: Admin mutation through the single-origin proxy
- **WHEN** an authenticated editor submits a Payload admin action through the blog origin
- **THEN** Next.js accepts the Server Action because the origin host is listed in `experimental.serverActions.allowedOrigins`

#### Scenario: Untrusted third-party origin
- **WHEN** a request arrives with an origin outside the configured CORS and CSRF allow-list
- **THEN** Payload rejects cookie-authenticated cross-origin access

### Requirement: GraphQL endpoint disabled
Payload CMS MUST disable its GraphQL endpoint so the REST API remains the sole query surface.

#### Scenario: Client calls GraphQL endpoint
- **WHEN** a client sends `POST /api/graphql`
- **THEN** Payload CMS responds with HTTP 404
