FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /usr/src/app

RUN npm install -g pnpm

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
COPY --chown=node:node prisma ./prisma

RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .

RUN HTTP_PROXY="" HTTPS_PROXY="" NO_PROXY="*" DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" pnpm run db:generate
RUN pnpm run build

ENV NODE_ENV=production
USER node
EXPOSE 3000

CMD ["sh", "-c", "pnpm run db:migrate:deploy && pnpm start"]
