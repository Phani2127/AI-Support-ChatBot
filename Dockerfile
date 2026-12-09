# syntax=docker/dockerfile:1
# Multi-stage build. Targets: "app" (API + document worker) and "web" (React UI behind nginx).
# Debian (glibc) base, not alpine: @napi-rs/canvas ships glibc binaries.

# ---- build the backend ------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get -o Acquire::Retries=5 update && apt-get -o Acquire::Retries=5 install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps
COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json ./
COPY src ./src
RUN npx prisma generate && npx tsc

# ---- build the frontend -----------------------------------------------------
FROM build AS frontend-build
COPY vite.config.ts ./
COPY frontend ./frontend
RUN npx vite build

# ---- web: static UI + reverse proxy to the API --------------------------------
FROM nginx:1.27-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend-build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80

# ---- app: API and worker share this image ------------------------------------
FROM node:22-bookworm-slim AS app
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get -o Acquire::Retries=5 update && apt-get -o Acquire::Retries=5 install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
# Tesseract OCR reads this from the working directory, so no download at runtime.
COPY eng.traineddata ./
RUN mkdir -p uploads/documents && chown -R node:node /app
USER node
EXPOSE 3003
CMD ["node", "dist/server.js"]
