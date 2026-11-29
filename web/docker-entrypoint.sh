#!/bin/sh
# Prerender the Astro site against the live CMS, then serve it.
#
# The static HTML is produced here (container start) instead of at image build
# time so that `docker compose build` never needs a running CMS. Restarting the
# container re-runs this script, which re-prerenders published content:
#
#   docker compose restart web
#
# The build is strict (see src/lib/payload.ts): if the CMS returns an error or
# is unreachable the script exits non-zero rather than serving empty pages, and
# the container restart policy retries it.
set -e

CMS_URL="${PAYLOAD_URL:-http://cms:4201}"
CMS_WAIT_SECONDS="${CMS_WAIT_SECONDS:-300}"

log() { printf '[web] %s\n' "$1"; }

log "Waiting for CMS at ${CMS_URL} (timeout ${CMS_WAIT_SECONDS}s)..."
elapsed=0
until node -e "fetch(process.argv[1] + '/api/globals/site_settings').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" "$CMS_URL" 2>/dev/null; do
    if [ "$elapsed" -ge "$CMS_WAIT_SECONDS" ]; then
        log "CMS is not reachable at ${CMS_URL} after ${CMS_WAIT_SECONDS}s."
        log "Start the cms service (or point PAYLOAD_URL at a reachable CMS); the site cannot be prerendered without it."
        exit 1
    fi
    sleep 2
    elapsed=$((elapsed + 2))
done

log "CMS is reachable. Prerendering static pages..."
./node_modules/.bin/astro build

log "Prerender complete. Starting server on ${HOST:-0.0.0.0}:${PORT:-4100}."
exec "$@"
