# ════════════════════════════════════════════════════════════════════════════
# BlogPilot AI — Production Dockerfile
# ════════════════════════════════════════════════════════════════════════════
# Multi-stage build:
#   1. `base`     — common OS layer + system deps (libc6-compat for Prisma)
#   2. `builder`  — installs npm deps, copies source, runs `next build`
#   3. `runner`   — minimal runtime image with only the standalone bundle
#
# The final image is ~150 MB and runs as a non-root user.
# Compatible with: Docker, Docker Compose, Kubernetes, fly.io, Railway,
# Google Cloud Run, AWS ECS/Fargate, Azure Container Apps.
# ════════════════════════════════════════════════════════════════════════════

# ─── Stage 1: Base ───────────────────────────────────────────────────────────
FROM node:20-alpine AS base
WORKDIR /app

# libc6-compat is required by Prisma's query engine on Alpine.
# openssl is required for Prisma to encrypt connections.
RUN apk add --no-cache libc6-compat openssl

# ─── Stage 2: Builder ────────────────────────────────────────────────────────
FROM base AS builder

# Bun is used for faster installs and as the build script runner.
RUN npm install -g bun

# Copy lockfile + package.json first to leverage Docker layer caching.
COPY package.json bun.lock* package-lock.json* ./
COPY prisma ./prisma

# Install deps (frozen lockfile for reproducible builds).
RUN bun install --frozen-lockfile

# Copy the rest of the source.
COPY . .

# Build the standalone production bundle.
# `next build` writes to .next/ — `output: "standalone"` in next.config.ts
# produces .next/standalone/ which is a self-contained Node server.
RUN bun run build

# ─── Stage 3: Runner ─────────────────────────────────────────────────────────
FROM base AS runner

# Run as non-root user for security (Next.js standalone supports this).
RUN addgroup --system --gid 1001 nodejs && \
    adduser  --system --uid 1001 nextjs

WORKDIR /app

# Copy the standalone bundle, static assets, and public folder.
# The standalone bundle includes only the files needed to run the server.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Prisma needs its schema at runtime to know the datasource provider.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma

# Switch to non-root user.
USER nextjs

# Next.js standalone server listens on $PORT (default 3000).
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

EXPOSE 3000

# Health check — the /api/health endpoint returns 200 if env is configured.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost:3000/api/health || exit 1

# Run the standalone server.
CMD ["node", "server.js"]
