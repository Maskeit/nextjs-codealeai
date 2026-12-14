# syntax=docker/dockerfile:1
#
# Targets:
#   (por defecto) runner -> app + migraciones y seed al arrancar (Coolify / un solo contenedor)
#   --target web         -> solo la app, sin Prisma CLI ni tsx (la más pequeña): las migraciones
#                           las aplicas tú aparte (ver README).

# ---------- base (herramientas de build) ----------
FROM node:24-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
# OpenSSL lo necesita el CLI de Prisma (migrate deploy)
RUN apk add --no-cache openssl ca-certificates \
 && corepack enable

# ---------- deps: todas las dependencias (solo para compilar) ----------
FROM base AS deps
# El store de pnpm fuera de /app y en caché de BuildKit: no viaja a ninguna imagen
ENV npm_config_store_dir=/pnpm/store
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --frozen-lockfile

# ---------- builder ----------
FROM deps AS builder
# Incluye /brand si existe en el contexto (marca del cliente); si no, se usa la genérica.
COPY . .

# Variables públicas que se incrustan en el build (si las usas)
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL

# El cliente de Prisma y el build no necesitan conexión a la base.
# `pnpm build` ejecuta antes `prebuild` (sincroniza la marca) y genera .next/standalone.
RUN pnpm db:generate && pnpm build

# ---------- tools: solo lo que necesitan `prisma migrate deploy` y el seed ----------
# Árbol de dependencias aparte con 6 paquetes (no todo el node_modules de la app).
FROM base AS tools
WORKDIR /migrate
ENV npm_config_store_dir=/pnpm/store
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Deja en package.json solo las dependencias del CLI y del seed (con las versiones del proyecto).
RUN node -e '\
const fs = require("node:fs");\
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));\
const keep = ["prisma", "tsx", "dotenv", "pg", "@prisma/client", "@prisma/adapter-pg"];\
pkg.dependencies = Object.fromEntries(keep.map((name) => [name, pkg.dependencies[name]]));\
delete pkg.devDependencies;\
delete pkg.scripts;\
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2));'
# No es --frozen-lockfile a propósito: el package.json recortado ya no coincide con el lock
# completo; pnpm reutiliza del lock las versiones ya resueltas. Al resolver consulta el
# registro: la caché de metadatos evita repetir esas peticiones en las siguientes builds.
RUN --mount=type=cache,target=/pnpm/store \
    --mount=type=cache,target=/root/.cache/pnpm \
    pnpm install --prod --no-frozen-lockfile --prefer-offline

# ---------- web: solo la app (sin pnpm, sin código fuente, sin devDependencies) ----------
FROM node:24-alpine AS web
WORKDIR /app

# Commit del que sale la imagen (se muestra junto a la versión): --build-arg APP_COMMIT=<sha>
ARG APP_COMMIT
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    APP_COMMIT=$APP_COMMIT

# Con usuario sin privilegios: si alguien explota la app no es root dentro del contenedor.
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 3000

# DATABASE_URL, AUTH_SECRET y KEY_ENCRYPTION_SECRET se definen al ejecutar el contenedor
# (ver docker-compose.yml). Las migraciones no corren en este target.
CMD ["node", "server.js"]

# ---------- runner (por defecto): web + migraciones y seed al arrancar ----------
FROM web AS runner
USER root
# OpenSSL: lo carga el motor de migraciones de Prisma
RUN apk add --no-cache openssl

WORKDIR /migrate
COPY --from=tools --chown=node:node /migrate/package.json ./package.json
COPY --from=tools --chown=node:node /migrate/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --from=builder --chown=node:node /app/prisma.config.ts ./prisma.config.ts
# El seed importa lib/auth/password, lib/secret-box y lib/prisma-client (+ el cliente generado)
COPY --from=builder --chown=node:node /app/lib ./lib

ENV PATH=/migrate/node_modules/.bin:$PATH
WORKDIR /app
USER node

# exec reemplaza sh por node, para que reciba las señales de apagado
CMD ["sh", "-c", "cd /migrate && prisma migrate deploy && prisma db seed && cd /app && exec node server.js"]
