# syntax=docker/dockerfile:1
# Yerel geliştirme ve CI içindir. Üretim imajı ve dağıtımı Aşama 5 runbook'unda, onayla ele alınır.
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @firsatmeydani/api...
COPY tsconfig.base.json ./
COPY apps/api apps/api
RUN pnpm --filter @firsatmeydani/api build \
 && pnpm --filter @firsatmeydani/api deploy --prod --legacy /out

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/v1/health/live || exit 1
CMD ["node", "dist/main.js"]
