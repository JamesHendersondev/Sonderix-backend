FROM node:24.12 AS builder

WORKDIR /usr/src/app

RUN npm install -g pnpm

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
COPY prisma ./prisma

RUN pnpm install --frozen-lockfile

COPY . .

ENV NODE_ENV=production
ENV POSTGRES_USER=sonderix_user
ENV POSTGRES_PASSWORD=supersecret
ENV POSTGRES_DB=sonderix_db
ENV DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}"

RUN pnpm run db:generate
RUN pnpm run build

FROM node:24.12 AS production

WORKDIR /usr/src/app

COPY --from=builder /usr/src/app ./

USER node
EXPOSE 3000

ENV NODE_ENV=production
ENV DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}"

COPY docker-entrypoint.sh ./
ENTRYPOINT ["./docker-entrypoint.sh"]
