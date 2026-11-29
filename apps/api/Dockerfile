# syntax=docker/dockerfile:1
# Build context is the REPO ROOT:  docker build -f apps/api/Dockerfile .
FROM node:22-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo

# Workspace manifests only, so the install layer is cached until dependencies change.
FROM base AS manifests
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/admin/package.json apps/admin/
COPY apps/api/package.json apps/api/
COPY apps/backoffice/package.json apps/backoffice/
COPY apps/web/package.json apps/web/
COPY packages/base/package.json packages/base/
COPY packages/contracts/package.json packages/contracts/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/

FROM manifests AS build
RUN pnpm install --frozen-lockfile --filter "@wb-lending/api..."
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/api apps/api
# "..." builds the api's workspace dependencies (contracts, core, base) first.
RUN pnpm --filter "@wb-lending/api..." build

FROM manifests AS prod-deps
RUN pnpm install --frozen-lockfile --prod --filter "@wb-lending/api..."

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3001
WORKDIR /repo
COPY --from=prod-deps /repo/ ./
COPY --from=build /repo/packages/contracts/dist packages/contracts/dist
COPY --from=build /repo/packages/core/dist packages/core/dist
COPY --from=build /repo/packages/base/dist packages/base/dist
COPY --from=build /repo/apps/api/dist apps/api/dist
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/docs').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# One-shot jobs reuse this image: node apps/api/dist/cli/migrate.js | seed.js
CMD ["node", "apps/api/dist/main.js"]
