# syntax=docker/dockerfile:1
# Multi-stage build: base -> deps (prod modules) -> dev (hot reload) | prod (small, non-root)
FROM node:20-alpine AS base
WORKDIR /app
ENV PORT=3005

# ---- production dependencies only ----
FROM base AS deps
COPY package*.json ./
RUN npm ci --omit=dev

# ---- development image (docker-compose.dev.yml uses this) ----
FROM base AS dev
ENV NODE_ENV=development
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["npx", "nodemon", "-L", "src/index.js"]

# ---- production image (default) ----
FROM base AS prod
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
USER node
EXPOSE 3005
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:${PORT}/health || exit 1
CMD ["node", "src/index.js"]
