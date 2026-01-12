FROM node:20-alpine AS builder

ENV NODE_ENV=production
WORKDIR /usr/src/app

RUN npm install -g pnpm

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
COPY prisma ./prisma

RUN pnpm install

COPY . .

ENV POSTGRES_USER=sonderix_user
ENV POSTGRES_PASSWORD=supersecret
ENV POSTGRES_DB=sonderix_db
ENV POSTGRES_TEST_DB=mydatabase_test
ENV DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}"

RUN HTTP_PROXY="" HTTPS_PROXY="" NO_PROXY="*" pnpm run db:generate
RUN pnpm run build

ENV NODE_ENV=production
USER node
EXPOSE 3000

CMD ["sh", "-c", "pnpm prisma migrate dev --name init && pnpm run db:migrate:deploy && pnpm start"]
