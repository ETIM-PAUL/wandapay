# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:22-slim AS build
WORKDIR /repo
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace=@wandapay/api --workspace=@wandapay/shared --include-workspace-root=false
COPY apps/api apps/api
COPY packages/shared packages/shared
RUN npm run build --workspace=@wandapay/api

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /repo/apps/api/dist/server.cjs .
USER node
EXPOSE 3000
CMD ["node", "server.cjs"]
