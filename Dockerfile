FROM node:20-alpine AS builder

RUN corepack enable

WORKDIR /usr/src/app

RUN apk add --no-cache python3 make g++ build-base openssl

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
COPY prisma ./prisma

RUN pnpm install --shamefully-hoist

COPY . .

RUN pnpm run db:generate

RUN pnpm run build

RUN pnpm prune --prod

FROM node:20-alpine AS production

RUN apk add --no-cache dumb-init openssl

ENV NODE_ENV=production
WORKDIR /usr/src/app

COPY --from=builder --chown=node:node /usr/src/app/package.json ./
COPY --from=builder --chown=node:node /usr/src/app/node_modules ./node_modules
COPY --from=builder --chown=node:node /usr/src/app/dist ./dist
COPY --from=builder --chown=node:node /usr/src/app/prisma ./prisma

USER node

EXPOSE 3000

ENTRYPOINT ["/usr/bin/dumb-init", "--"]

CMD ["node", "dist/index.js"]
