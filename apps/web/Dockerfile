# ==========================================
# STAGE 1: Build source
# ==========================================
FROM node:22-alpine AS builder

WORKDIR /app

RUN npm install -g pnpm@10.2.0

# Copy lock and workspaces
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY packages/typescript-config/package.json ./packages/typescript-config/
COPY packages/validation-schemas/package.json ./packages/validation-schemas/

# Copy dependencies packages source
COPY packages/typescript-config ./packages/typescript-config
COPY packages/validation-schemas ./packages/validation-schemas
COPY apps/web ./apps/web

# Install all dependencies (dev included) to build
RUN pnpm install --frozen-lockfile

# Build everything
RUN pnpm --filter @stocksphere/validation-schemas build && \
    pnpm --filter @stocksphere/web build

# ==========================================
# STAGE 2: Run production image
# ==========================================
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Run container as a secure non-root user
USER node

# Copy public files and standalone bundle from builder
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"

CMD ["node", "apps/web/server.js"]
