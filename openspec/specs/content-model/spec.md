# Content model

## Purpose

Define the Payload CMS collections, globals, content blocks, upload security rules, and access controls that back blog.jacky.fan.

## Requirements

### Requirement: Posts collection schema and draft visibility
The `posts` collection MUST store `title`, unique `slug`, `status` (`draft` or `published`, default `draft`), `publishedDate`, `author`, `description`, comma-separated `tags`, ordered `content` blocks, and optional `featuredImage`, with Payload versions and autosave enabled.

#### Scenario: Anonymous reader queries posts
- **WHEN** an unauthenticated client reads `/api/posts`
- **THEN** Payload returns only documents with `status` equal to `published`

#### Scenario: Anonymous reader requests drafts
- **WHEN** an unauthenticated client sends a read request with `?draft=true`
- **THEN** the `posts` read access check denies the request outright

#### Scenario: Authenticated user manages posts
- **WHEN** an authenticated CMS user creates, updates, deletes, or reads drafts in `posts`
- **THEN** Payload permits the operation

### Requirement: Content block types and legacy Slate normalization
A post `content` field SHALL accept `richText`, `ckRichText`, `codeBlock`, and `twoColumnImage` blocks in any order, and `normalizeContentBlocks` MUST wrap legacy Slate node arrays as a single `richText` block on `afterRead` and `beforeValidate`.

#### Scenario: Post contains mixed block types
- **WHEN** a post stores `richText`, `ckRichText`, `codeBlock`, and `twoColumnImage` blocks
- **THEN** Payload validates and persists all four block types in order

#### Scenario: Legacy Slate document is read or validated
- **WHEN** a stored post has a `content` array of Slate nodes without `blockType`
- **THEN** `normalizeContentBlocks` wraps those nodes inside a single `richText` block so the post remains renderable

### Requirement: Media upload constraints and SVG sandboxing
The `media` upload collection MUST allow only PNG, JPEG, WebP, AVIF, GIF, SVG, and WebM files up to 10 MB, generate `thumbnail` (400x300) and `card` (768x576) image sizes, validate uploaded SVG XML against active content, and serve SVG responses sandboxed.

#### Scenario: SVG upload is served to a browser
- **WHEN** a browser requests an uploaded `image/svg+xml` file from `/api/media/...`
- **THEN** the response includes `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'` and `X-Content-Type-Options: nosniff`

#### Scenario: Disallowed file type or active SVG content is uploaded
- **WHEN** a user uploads a file outside the allowed MIME types or an SVG containing active content
- **THEN** Payload rejects the upload

### Requirement: Globals and user authentication
Payload CMS MUST expose the `about` global (`body` Slate rich text), the `site_settings` global (`navLinks`, `footerCopyright`, `footerLinks`, and `homeAbout`), and the `users` auth collection with API keys enabled (`useAPIKey: true`) and a minimum 32-character `PAYLOAD_SECRET`.

#### Scenario: CMS boots with a short secret
- **WHEN** Payload CMS starts with `PAYLOAD_SECRET` shorter than 32 characters
- **THEN** the CMS refuses to boot

#### Scenario: Authenticated server reads via API key
- **WHEN** the web server sends `Authorization: users API-Key <key>` using `PAYLOAD_API_KEY`
- **THEN** Payload authenticates the request as that user
