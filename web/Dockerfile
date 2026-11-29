# ─── Build stage ─────────────────────────────────────────────────────────────
# Static HTML for all public pages is prerendered here. The CMS must be
# reachable during this build: an unreachable CMS aborts the build instead of
# baking empty pages into the image. Pass a reachable PAYLOAD_URL below and
# make sure the CMS container is up and reachable from the build container.
FROM node:26-alpine AS builder

WORKDIR /app

RUN npm install -g pnpm@12.15.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# PAYLOAD_URL must point at a CMS reachable from this build container (the
# default only works when the CMS runs on the same host/network namespace).
# The build fails if the CMS cannot be reached — see src/lib/payload.ts.
ARG PAYLOAD_URL=http://localhost:4101
ENV PAYLOAD_URL=${PAYLOAD_URL}
RUN pnpm run build

# ─── Production stage ─────────────────────────────────────────────────────────
# Serves the prerendered HTML plus the on-demand routes (live preview, API).
FROM node:26-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4100

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 4100

CMD ["node", "dist/server/entry.mjs"]
