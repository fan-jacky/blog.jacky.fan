> **Note:** this repository now runs the **Astro 7 + Payload 3** stack on `dev` and `main`. The sections below still describe the previous Nuxt implementation. Current architecture: [`SPEC.md`](SPEC.md). Deployment: [`deploy-instruction.md`](deploy-instruction.md).

[![wakatime](https://wakatime.com/badge/user/2cbd8003-b8b8-4565-92d7-ad9c23ff1846/project/ed273847-d383-4848-bc59-aa9c0f237566.svg)](https://wakatime.com/badge/user/2cbd8003-b8b8-4565-92d7-ad9c23ff1846/project/ed273847-d383-4848-bc59-aa9c0f237566)

# Nuxt Blog

Nuxt Blog is a blog web application built with Nuxt.js and Tailwind CSS. It uses the [Nuxt Content](https://content.nuxtjs.org/) module to load markdown files as blog posts.

## Features
- Markdown blog posts
- Dark mode
- RSS feed
- SEO
- Table of Content
- Next Article / Previous Article
- Sitemap
- etc.

<!-- ## Screenshots -->

## Setup

1. Clone this repository
2. Setup Environment Variables:

```
NUXT_PUBLIC_GTAG_ID=G-XXXXXXXXXX
```

3. Start the server:

```bash
# Recommended Node.js version: >=22.0.0

# Make sure to install the dependencies:
pnpm install

# Start the development server on http://localhost:3000
pnpm dev

# Build the application for production:
pnpm build

# Locally preview production build:
pnpm preview

```


## Learn More
This project uses the following tech:
- [Nuxt.js](https://nuxtjs.org/)
- [Nuxt Content](https://content.nuxtjs.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [DaisyUI](https://daisyui.com/)
- [Heroicons](https://heroicons.com/)
- [Utterances](https://utteranc.es/)
- [Google Analytics](https://analytics.google.com/analytics/web/)
- [Cloudflare Pages](https://pages.cloudflare.com/)
