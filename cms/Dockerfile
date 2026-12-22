# ─── Build stage ─────────────────────────────────────────────────────────────
FROM node:26-alpine AS builder

WORKDIR /app

RUN npm install -g pnpm@12.15.0

# Install dependencies (including devDependencies needed for the build).
# Pass a fixed build-time placeholder inline instead of ARG/ENV so it is never
# recorded in image metadata; the real runtime secret comes from cms/.env.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json next.config.ts next-env.d.ts ./
COPY src ./src
RUN PAYLOAD_SECRET=build-time-placeholder-not-a-real-secret-0001 pnpm install --frozen-lockfile

# Patch Form component: fix client-side navigation in Docker
RUN find node_modules -path '*/@payloadcms/ui/dist/forms/Form/index.js' -exec sed -i 's|startRouteTransition(() => router.push(redirect));|startRouteTransition(() => { setTimeout(() => { window.location.href = redirect; }, 100); });|' {} \;

# Copy source and build
COPY . .
# Force clean build - remove all caches, then drop devDependencies before copy.
RUN rm -rf .next .turbo node_modules/.cache \
    && PAYLOAD_SECRET=build-time-placeholder-not-a-real-secret-0001 pnpm run build \
    && pnpm prune --prod --ignore-scripts

# ─── Production stage ─────────────────────────────────────────────────────────
FROM node:26-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001

RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
       /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
    && mkdir -p /app/uploads \
    && chown -R node:node /app

# Copy only what is needed to run the app
COPY --from=builder --chown=node:node /app/.next ./.next
# Server source maps of application code should not ship in a production image.
RUN find .next -name '*.map' -delete
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/next.config.ts ./
COPY --from=builder --chown=node:node /app/tsconfig.json ./

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/', { redirect: 'manual' }).then(r => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "./node_modules/next/dist/bin/next", "start"]
