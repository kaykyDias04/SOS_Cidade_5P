FROM node:24-slim AS base
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci

# Development stage
FROM base AS dev
COPY . .
RUN npx prisma generate
EXPOSE 8000
# Aplica as migrations antes de subir, para um volume de banco novo já ter o esquema.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run dev"]

# Production stage
FROM base AS prod
COPY . .
RUN npx prisma generate && npm run build && chown -R node:node /app
USER node
EXPOSE 8000
# 'npm start' will run: prisma migrate deploy && node dist/server.js
CMD ["npm", "start"]
