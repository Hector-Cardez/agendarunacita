FROM node:26-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY packages/contracts/package.json packages/contracts/package.json

RUN npm ci

COPY . .
RUN npm run build \
  && mkdir -p /data \
  && chown -R node:node /app /data

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATA_DIR=/data

USER node
EXPOSE 3000

CMD ["npm", "start", "-w", "@agendarunacita/server"]
