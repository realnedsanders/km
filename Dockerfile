FROM node:26-alpine

RUN apk add --no-cache tini \
 && npm install -g pnpm@9.12.0

WORKDIR /app

COPY package.json pnpm-workspace.yaml ./
COPY tsconfig.base.json ./
COPY server/package.json server/
COPY web/package.json web/

RUN pnpm install

COPY . .

EXPOSE 4000 5173

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["pnpm", "dev"]
