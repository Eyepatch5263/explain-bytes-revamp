# syntax=docker/dockerfile:1

FROM node:22-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

# --- 1. Install all dependencies (including devDependencies for Vite + esbuild) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile

# --- 2. Build client (dist/public) and server (dist/index.js) ---
FROM base AS builder
COPY . .
COPY --from=deps /app/node_modules ./node_modules

# Reads VITE_* vars from /app/.env automatically; NODE_ENV=production omits dev debug script
RUN NODE_ENV=production pnpm_config_verify_deps_before_run=false pnpm build

# --- 3. Production dependencies only ---
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN pnpm install --prod --frozen-lockfile

# --- 4. Minimal Cloud Run runtime image ---
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/dist ./dist
COPY --chown=node:node --from=builder /app/.env ./.env

USER node

EXPOSE 8080

CMD ["node", "dist/index.js"]