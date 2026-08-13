# Production image for Fly.io. Local development still uses `npm run dev` (no Docker).
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ENV NEXT_DIST_DIR=.next-build
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080
ENV SACHIV_DATA_DIR=/data

EXPOSE 8080

RUN chmod +x scripts/fly-start.sh
CMD ["scripts/fly-start.sh"]
