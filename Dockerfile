# The image of the site: one Next.js server (Payload inside), built by Coolify.
#
# - Node 26 LTS, patched (22.23.4 / 24.22.1 / 26.12.1 fix CVE-2026-111497, the Brotli decoder).
#   Both base images are pinned by version AND digest: Renovate proposes the next ones.
# - The build WRITES to the database named by DATABASE_URI (`bun run build` migrates, then
#   `next build` reads). Coolify hands the variables to `docker build` as build arguments and
#   adds the database to the build's hosts, which is why this is a Dockerfile and not Railpack
#   (the Railpack builder of this Coolify ignores those hosts).
# - The arguments below are build-stage only. They are never copied to the final image, whose
#   variables are given by Coolify when the container starts.

# 1. Dependencies, from the lockfile alone.
FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# 2. Build, on the Node version that runs the server.
FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS build
WORKDIR /app
COPY --from=deps /usr/local/bin/bun /usr/local/bin/bun
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG DATABASE_URI
ARG PAYLOAD_SECRET
ARG S3_BUCKET
ARG S3_ENDPOINT
ARG S3_ACCESS_KEY_ID
ARG S3_SECRET_ACCESS_KEY
ARG S3_REGION
ARG FORVOYEZ_TOKEN
ARG GEMINI_API_KEY
ARG RESEND_TOKEN
ARG REVALIDATE_SECRET
ARG NEXT_PUBLIC_SERVER_URL
# Version skew (a page opened before a deploy), see src/scripts/build-ids.mjs:
# - Stable Server Actions key across builds (derived from PAYLOAD_SECRET, unless Coolify provides
#   NEXT_SERVER_ACTIONS_ENCRYPTION_KEY): the id of submitContactForm no longer changes on every deploy.
# - .deployment-id: `deploymentId` of next.config.mjs, the commit when Coolify passes SOURCE_COMMIT.
ARG NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
ARG SOURCE_COMMIT
ENV NEXT_TELEMETRY_DISABLED=1
RUN node src/scripts/build-ids.mjs deployment-id > .deployment-id \
	&& NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="${NEXT_SERVER_ACTIONS_ENCRYPTION_KEY:-$(node src/scripts/build-ids.mjs server-actions-key)}" \
	bun run build

# 3. What runs. The app is copied whole: `next start` needs .next, node_modules and the sources
#    that next.config.ts and the Payload config import.
FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--no-deprecation PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app ./
# Never root: `node` is the unprivileged user of the base image.
USER node
EXPOSE 3000
# Health of the container: "the Next server answers" (/api/health/live: no database, no secret).
# Coolify reads this instruction: on deploy it waits for "healthy" before it sends traffic to the new container,
# and keeps the previous one when the new one never gets there. Written with node because the image has neither
# curl nor wget. Keep it on ONE line with these four options: Coolify parses them from this file.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node_modules/.bin/next", "start"]
