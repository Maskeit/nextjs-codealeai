# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# OpenSSL lo necesita el CLI de Prisma (migrate deploy)
RUN corepack enable \
 && apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Incluye /brand si existe en el contexto (marca del cliente); si no, se usa la genérica.
COPY . .

# Variables públicas que se incrustan en el build (si las usas)
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL

# El cliente de Prisma y el build no necesitan conexión a la base.
# `pnpm build` ejecuta antes `prebuild` (sincroniza la marca).
RUN pnpm db:generate && pnpm build

# Commit del que sale la imagen (se muestra junto a la versión): --build-arg APP_COMMIT=<sha>
ARG APP_COMMIT
ENV APP_COMMIT=$APP_COMMIT

# DATABASE_URL se define al ejecutar el contenedor (ver docker-compose.yml)
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
EXPOSE 3000

# exec reemplaza sh por node, para que reciba las señales de apagado
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && pnpm db:seed && exec pnpm start -H 0.0.0.0"]
