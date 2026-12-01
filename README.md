# AI Playground (core)

Herramienta **white-label** y open source para probar y comparar APIs, API keys y modelos de IA lado a lado: respuestas, latencia, tokens y costo. No es un chat de propósito general: su función es comparar.

Este repositorio es el **core**. No contiene ninguna marca: cada instalación define su nombre, logos y colores en `brand/brand.json` (ver [White-label](#white-label)).

## Funcionalidades

- Chat con streaming y respuestas en **Markdown** (código con resaltado, tablas, listas).
- Protocolos: **OpenAI** `chat/completions` (y compatibles: Kimi/Moonshot, Qwen, DeepSeek…), **OpenAI Responses** (`/responses`) y **Anthropic** `messages`.
- Por proveedor: **importar modelos** (`GET /models`), **consultar saldo** (`GET /users/me/balance`).
- **Estimación de tokens** de entrada mientras escribes (`/tokenizers/estimate-token-count`, `/responses/input_tokens` o `/messages/count_tokens`).
- Registro de uso (tokens, costo y latencia) y dashboard de resultados.
- Errores normalizados y traducidos: clave rechazada, saldo insuficiente, límite de peticiones, timeout, DNS, modelo inexistente…

## Privacidad

Los datos viven en tu propia base PostgreSQL: API keys, proveedores, modelos e historial de uso (solo métricas, nunca el contenido de los mensajes). Los chats se guardan en el `localStorage` del navegador. Las claves solo se usan en el servidor para llamar al proveedor y nunca vuelven al navegador.

## Instalación local

### Requisitos

- [Node.js](https://nodejs.org/) 20 o superior
- [pnpm](https://pnpm.io/) (`corepack enable` activa la versión del proyecto)
- PostgreSQL 14+ (o Docker, para usar el `docker-compose.yml` incluido)

### Pasos

```bash
# 1. Clonar e instalar dependencias
git clone https://github.com/Maskeit/nextjs-codealeai.git
cd nextjs-codealeai
pnpm install

# 2. Variables de entorno
cp .env.example .env

# 3. Base de datos
docker compose up -d postgres   # o usa tu propio PostgreSQL y ajusta DATABASE_URL
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# 4. Desarrollo
pnpm dev
```

Abre <http://localhost:3000>, ve a `/config`, pega la API key de un proveedor y ya puedes chatear y comparar.

### Todo con Docker

```bash
docker compose --profile app up --build
```

La imagen aplica las migraciones y el seed al arrancar. Solo necesita `DATABASE_URL`.

## White-label

1. Copia `brand/brand.example.json` a `brand/brand.json` y edita los valores.
2. Pon tus logos e icono en `brand/` (rutas relativas a esa carpeta).
3. `pnpm dev` / `pnpm build` ejecutan `pnpm brand:sync`, que copia los assets a `public/brand/` y genera `lib/generated/brand.json`.

`brand/brand.json` y los assets propios están en `.gitignore`. Si falta un campo o un asset se usa la marca genérica. En el código, la marca se lee siempre desde `lib/brand.ts`, y en los locales se usa `{brand}`. Detalles en [brand/README.md](brand/README.md).

En CI (GitHub Actions) se puede inyectar la marca con el secret `BRAND_ARCHIVE` (un `.tar.gz` de `brand/` en base64). Ver `.github/workflows/docker.yml`.

## Base de datos (PostgreSQL + Prisma)

- Schema en `prisma/schema.prisma`; cliente con el driver adapter `@prisma/adapter-pg` (`lib/prisma-client.ts`).
- Todo el acceso a datos pasa por Prisma Client: sin raw queries.
- Para cambiar el schema: edita `schema.prisma` y ejecuta `pnpm db:migrate --name <cambio>`.

> **Migrar desde la versión SQLite:** las migraciones se regeneraron para PostgreSQL. Crea la base nueva con `pnpm db:migrate` y vuelve a cargar tus proveedores y API keys en `/config`.

## Endpoints internos

| Ruta | Método | Descripción |
| --- | --- | --- |
| `/api/chat` | POST | Stream del modelo (`{ modelId, messages }`) |
| `/api/chat/tokens` | POST | Estimación de tokens de entrada |
| `/api/providers/:id/models` | GET | Modelos que ofrece el proveedor |
| `/api/providers/:id/balance` | GET | Saldo de la cuenta del proveedor |

Los errores siempre tienen la forma `{ error: { code, message, status, params?, providerMessage?, retryAfter? } }`.

### Roadmap (fase 2)

- `/anthropic/v1/messages` en proveedores compatibles (base path configurable).
- Herramientas de Kimi: `/v1/tools/search`, `/v1/tools/search_pro`, `/v1/tools/fetch`.
- Archivos: `/v1/files` (subir, listar, info, borrar, contenido).
- Batches: `/v1/batches` (crear, listar, detalle, cancelar).

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Servidor de desarrollo (sincroniza la marca antes) |
| `pnpm build` / `pnpm start` | Compila y sirve en producción |
| `pnpm lint` | ESLint |
| `pnpm brand:sync` | Regenera la marca desde `brand/` |
| `pnpm db:generate` | Genera el cliente de Prisma |
| `pnpm db:migrate` | Crea y aplica migraciones (desarrollo) |
| `pnpm db:seed` | Carga proveedores y modelos de ejemplo (no pisa tus claves ni precios) |
| `pnpm db:studio` | Abre Prisma Studio |
| `pnpm exec prisma migrate reset` | Reset completo: borra todo, rehace las tablas y corre el seed |

## Problemas comunes

- **`DATABASE_URL no está definida`:** copia `.env.example` a `.env`.
- **No conecta a la base:** comprueba que Postgres esté corriendo (`docker compose ps`).
- **No aparecen modelos en el chat:** agrega la API key de un proveedor en `/config` o usa "Importar modelos".
- **Costos en 0:** los precios por millón de tokens se rellenan a mano en `/config`.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Este proyecto sigue el [código de conducta](CODE_OF_CONDUCT.md).

## Licencia

[Apache License 2.0](LICENSE). Ver también [NOTICE](NOTICE). Las marcas y assets de cada instalación no forman parte de este repositorio.
