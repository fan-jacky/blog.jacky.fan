# ─── Dependencies + build ─────────────────────────────────────────────────────
# Pages render on demand (output: 'server'), so the build never contacts the
# CMS. Content comes from the CMS at request time and is cached per route until
# the CMS revalidation hook purges it, so publishing does not need a rebuild.
FROM node:26-alpine AS builder

WORKDIR /app

RUN npm install -g pnpm@12.15.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# PUBLIC_* values are inlined at build time by Astro.
ARG PUBLIC_PAYLOAD_URL=""
ARG PUBLIC_GTAG_ID=""
ENV PUBLIC_PAYLOAD_URL=$PUBLIC_PAYLOAD_URL
ENV PUBLIC_GTAG_ID=$PUBLIC_GTAG_ID
ENV ASTRO_TELEMETRY_DISABLED=1

RUN pnpm build && pnpm prune --prod

# ─── Production stage ─────────────────────────────────────────────────────────
# Serves the on-demand routes (pages, live preview, API) from the built server.
FROM node:26-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4100
ENV ASTRO_TELEMETRY_DISABLED=1

RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
       /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
    && chown node:node /app

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/dist ./dist

USER node

EXPOSE 4100

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4100) + '/favicon.ico').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/server/entry.mjs"]
