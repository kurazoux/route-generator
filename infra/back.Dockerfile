FROM node:22-alpine

RUN npm install -g pnpm@12

WORKDIR /app

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @route-gen/back build

ENV PORT=3001
EXPOSE 3001

CMD ["node", "back/dist/main.js"]
