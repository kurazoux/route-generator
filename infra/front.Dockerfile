FROM node:22-alpine

RUN npm install -g pnpm@12

WORKDIR /app

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @route-gen/front build

ENV PORT=3000
EXPOSE 3000

CMD ["pnpm", "--filter", "@route-gen/front", "start"]
