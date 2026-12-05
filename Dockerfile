# syntax=docker/dockerfile:1

# ---- deps ----
# Node 22 matches the backend image and satisfies Next 15's >=18.18 floor.
FROM node:22-alpine AS deps
WORKDIR /app
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm ci

# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
ENV HUSKY=0

# NEXT_PUBLIC_* values are inlined into the client bundle by `next build`, so they
# have to arrive as a build arg. Setting this on the Cloud Run service would do
# nothing -- by then the JavaScript is already written. It is not a secret: it
# ships inside the bundle and is visible to anyone who opens the site.
ARG NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL

# next.config.mjs keys distDir off NODE_ENV, so production must be set for the
# build to land in .next-build (the paths copied below depend on it).
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- run ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Cloud Run overrides PORT; this is the local/default fallback. HOSTNAME must be
# 0.0.0.0 or the standalone server listens on localhost only and Cloud Run's
# health check never connects.
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# `output: "standalone"` writes a ready-to-run tree, but Next deliberately leaves
# out the two directories it serves verbatim -- they are copied in by hand.
COPY --from=build --chown=nextjs:nodejs /app/.next-build/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next-build/static ./.next-build/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 8080

CMD ["node", "server.js"]
