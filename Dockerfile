FROM node:20-bookworm-slim AS builder
WORKDIR /usr/src/app

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npm run build

RUN npm prune --omit=dev

FROM node:20-alpine AS production
ENV NODE_ENV=production
WORKDIR /usr/src/app
COPY package.json package-lock.json ./
COPY --from=builder --chown=node:node /usr/src/app/node_modules ./node_modules
COPY --from=builder --chown=node:node /usr/src/app/dist ./dist
COPY --from=builder --chown=node:node /usr/src/app/prisma/schema.prisma ./prisma/schema.prisma
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
