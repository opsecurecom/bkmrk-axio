FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* && npm install -g pnpm@11.25.0
WORKDIR /pulse
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 API_URL=http://api:4300
ENV ADMIN_UPSTREAM=http://api:4310
ARG APP_URL=http://localhost:3000
ARG TRACKER_URL
ARG GITHUB_URL
ARG ENABLE_BOOKMARKLET=true
RUN pnpm install --frozen-lockfile && pnpm exec prisma generate && pnpm build && chown -R node:node /pulse/apps/web/.next
USER node
ENV NODE_ENV=production
CMD ["pnpm","start"]
