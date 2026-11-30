# syntax=docker/dockerfile:1
# Build context is the REPO ROOT:  docker build -f apps/backoffice/Dockerfile .
FROM node:22-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo

FROM base AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/admin/package.json apps/admin/
COPY apps/api/package.json apps/api/
COPY apps/backoffice/package.json apps/backoffice/
COPY apps/web/package.json apps/web/
COPY packages/base/package.json packages/base/
COPY packages/contracts/package.json packages/contracts/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile --filter "@wb-lending/backoffice..."
COPY apps/backoffice apps/backoffice
ARG PORTAL_URL=/portal
ENV PORTAL_URL=$PORTAL_URL
RUN pnpm --filter "@wb-lending/backoffice" build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /repo
# output: 'standalone' (next.config.ts) traces only what the server needs, from the repo root.
COPY --from=build /repo/apps/backoffice/.next/standalone ./
COPY --from=build /repo/apps/backoffice/.next/static apps/backoffice/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
# API_URL is read at runtime (server-side), e.g. http://api:3001
CMD ["node", "apps/backoffice/server.js"]
