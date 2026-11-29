# ─── Dependencies + app source ────────────────────────────────────────────────
# Nothing is prerendered here on purpose. `docker compose build` must work
# without a running CMS, and Docker builds cannot reach the compose network or
# start other containers. The static HTML is produced at container start by
# docker-entrypoint.sh, against the live CMS (see `ENV PAYLOAD_URL`).
FROM node:26-alpine AS builder

WORKDIR /app

RUN npm install -g pnpm@12.15.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# ─── Production stage ─────────────────────────────────────────────────────────
# Serves the prerendered HTML plus the on-demand routes (live preview, API).
# The app source and dev dependencies stay in the image because `astro build`
# runs on every container start (restarting re-prerenders published content).
FROM node:26-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4100
# The start-up prerender must not phone home; keep startup offline-safe.
ENV ASTRO_TELEMETRY_DISABLED=1

COPY --from=builder /app ./

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 4100

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "dist/server/entry.mjs"]
