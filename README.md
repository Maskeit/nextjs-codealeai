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

Los datos viven en tu propia base PostgreSQL: API keys, proveedores, modelos e historial de uso (solo métricas, nunca el contenido de los mensajes). Los chats se guardan en el `localStorage` del navegador. Las API keys se guardan **cifradas** (ver [Seguridad de las API keys](#seguridad-de-las-api-keys)), solo se usan en el servidor para llamar al proveedor y nunca vuelven al navegador.

## Autenticación

El acceso es por **lista blanca**: no hay registro público. Las cuentas las crea un administrador.

- **Activada por defecto.** Exige `AUTH_SECRET` (mínimo 32 caracteres, `openssl rand -base64 32`). Sin ella la app responde 500 con el motivo en el log: falla cerrada.
- **Solo para desarrollo local:** `AUTH_DISABLED=true` desactiva el login (no lo uses en un servidor público).
- Sesión en una cookie `HttpOnly` firmada (7 días). Las contraseñas se guardan con scrypt. Tras 5 intentos fallidos por correo se bloquea 15 minutos.
- La protección va en capas: `proxy.ts` (firma de la cookie) y, en cada lectura de datos, acción y route handler, `requireUser()` / `requireApiUser()` de `lib/auth/session.ts`, que además comprueba que el usuario siga activo.

### Gestionar usuarios

```bash
pnpm users create tu@correo.com    # pide la contraseña (mínimo 12 caracteres)
pnpm users passwd tu@correo.com
pnpm users disable tu@correo.com   # revoca el acceso al instante
pnpm users enable tu@correo.com
pnpm users delete tu@correo.com
pnpm users list
```

En Docker/Coolify, sin terminal: define `ADMIN_EMAIL` y `ADMIN_PASSWORD` en el primer arranque. El seed crea esa cuenta solo si no existe (nunca pisa una contraseña); después quita `ADMIN_PASSWORD` del entorno. Con una terminal del contenedor también sirve `pnpm users create <email>`.

## Seguridad de las API keys

- Las keys se guardan **cifradas** en PostgreSQL (AES-256-GCM, `lib/secret-box.ts`) con `KEY_ENCRYPTION_SECRET` (mínimo 32 caracteres, `openssl rand -base64 32`), que vive en el entorno y no en la base: un volcado o backup de la base no las revela por sí solo.
- Se descifran solo en el servidor, justo antes de llamar al proveedor. La UI recibe únicamente si hay key y sus últimos 4 caracteres (columna `keyHint`).
- **Guarda `KEY_ENCRYPTION_SECRET` también fuera del servidor y no la cambies**: si se pierde o cambia, las keys guardadas no se pueden recuperar y hay que volver a pegarlas en `/config`.
- Si actualizas desde una versión con keys en texto plano, el seed las cifra en el siguiente arranque (falla con un mensaje claro si falta `KEY_ENCRYPTION_SECRET`).
- Postgres no se publica fuera de la máquina (`127.0.0.1:5432`) y `POSTGRES_PASSWORD` es obligatoria. En un servidor, bloquea además el puerto 5432 en el firewall.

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
cp .env.example .env        # y define las variables obligatorias (ver la tabla de abajo)

# 3. Base de datos
docker compose up -d postgres   # o usa tu propio PostgreSQL y ajusta DATABASE_URL
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm users create tu@correo.com   # no hace falta con AUTH_DISABLED=true

# 4. Desarrollo
pnpm dev
```

Abre <http://localhost:3000>, ve a `/config`, pega la API key de un proveedor y ya puedes chatear y comparar.

> Tras un `git pull` que cambie `prisma/schema.prisma`, ejecuta `pnpm db:generate` (el cliente de `lib/generated` no está en git) y `pnpm db:migrate`, y reinicia `pnpm dev`. Si no, Prisma responde `Unknown field ...`.

### Variables de entorno

Se definen en `.env` (plantilla en [.env.example](.env.example)). `pnpm dev` las lee directamente; el contenedor solo recibe las que `docker-compose.yml` lista en `environment:`.

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | Sí (compose) | Contraseña de PostgreSQL. Debe coincidir con la de `DATABASE_URL` en local. Solo se aplica al crear el volumen de datos |
| `DATABASE_URL` | Sí | Conexión a PostgreSQL (en compose se arma sola) |
| `KEY_ENCRYPTION_SECRET` | Sí | Cifra las API keys guardadas (mínimo 32 caracteres) |
| `AUTH_SECRET` | Sí (si hay login) | Firma las sesiones (mínimo 32 caracteres) |
| `AUTH_DISABLED` | No | `true` desactiva el login (solo desarrollo local) |
| `AUTH_COOKIE_SECURE` | No | `false` para servir por http fuera de HTTPS |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | No | Primer usuario, creado por el seed solo si no existe |
| `UPDATE_CHECK`, `UPDATE_CHECK_REPO`, `UPSTREAM_TIMEOUT_MS` | No | Ver [.env.example](.env.example) |

Genera los secretos con `openssl rand -base64 32` (la contraseña de la base, con `openssl rand -hex 24`). Si el valor lleva `#` o `$`, ponlo entre comillas y evita esos caracteres en contraseñas: dotenv y Compose los interpretan.

### Todo con Docker

```bash
docker compose --profile app up -d --build
```

`docker compose up -d` a secas **solo levanta Postgres**: el servicio `app` está en el perfil `app`. Con `pnpm dev` y el contenedor `app` no uses el puerto 3000 a la vez; ambos comparten la misma base (volumen `pgdata`) y, por tanto, el mismo `KEY_ENCRYPTION_SECRET`.

| Cambio | Qué hacer |
| --- | --- |
| Variables del `.env` | `docker compose --profile app up -d --force-recreate app` (sin reconstruir) |
| Código o Dockerfile | `docker compose --profile app up -d --build` |

La imagen por defecto (`runner`) aplica las migraciones y el seed al arrancar. Usa la salida `standalone` de Next.js, instala las herramientas de migración (Prisma CLI y tsx) en un árbol aparte (`/migrate`) y corre sin privilegios de root. La primera construcción es lenta porque resuelve esas dependencias en el registro de npm; después se reutiliza la caché.

Para una imagen más pequeña, sin Prisma CLI ni tsx, construye `docker build --target web .`: esa variante **no** aplica migraciones ni seed, así que ejecútalos aparte antes de arrancarla.

El puerto de Postgres solo se publica en `127.0.0.1`; en un servidor, bloquea además el 5432 en el firewall.

## White-label

1. Copia `brand/brand.example.json` a `brand/brand.json` y edita los valores.
2. Pon tus logos e icono en `brand/` (rutas relativas a esa carpeta).
3. `pnpm dev` / `pnpm build` ejecutan `pnpm brand:sync`, que copia los assets a `public/brand/` y genera `lib/generated/brand.json`.

`brand/brand.json` y los assets propios están en `.gitignore`. Si falta un campo o un asset se usa la marca genérica. En el código, la marca se lee siempre desde `lib/brand.ts`, y en los locales se usa `{brand}`. Detalles en [brand/README.md](brand/README.md).

## Base de datos (PostgreSQL + Prisma)

- Schema en `prisma/schema.prisma`; cliente con el driver adapter `@prisma/adapter-pg` (`lib/prisma-client.ts`).
- Todo el acceso a datos pasa por Prisma Client: sin raw queries.
- Para cambiar el schema: edita `schema.prisma` y ejecuta `pnpm db:migrate --name <cambio>`.
- Las API keys van cifradas y `Provider.keyHint` guarda sus últimos 4 caracteres. El seed (`pnpm db:seed`, o al arrancar el contenedor) cifra las keys antiguas en texto plano y rellena `keyHint`.

> **Migrar desde la versión SQLite:** las migraciones se regeneraron para PostgreSQL. Crea la base nueva con `pnpm db:migrate` y vuelve a cargar tus proveedores y API keys en `/config`.

## Versiones y actualizaciones

- Cada versión del core es un tag `vX.Y.Z` (ver [CHANGELOG.md](CHANGELOG.md), con los cambios y las acciones necesarias al actualizar).
- La versión instalada aparece en la barra lateral, junto al commit del que sale la imagen.
- Si hay un tag más nuevo en GitHub, se muestra el aviso "Nueva versión X disponible" con un enlace. La consulta se hace desde el servidor, se guarda una hora y se desactiva con `UPDATE_CHECK=false` (`UPDATE_CHECK_REPO=owner/repo` cambia el repositorio consultado).
- **Imágenes de cliente:** solo se construyen desde los templates. Cada repo de deploy fija su versión con `CORE_REF` en su workflow (por ejemplo `v0.2.0`), y la imagen se publica con esa etiqueta. Así cada cliente decide cuándo actualizar.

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
| `pnpm users <cmd>` | Gestiona usuarios (create, passwd, enable, disable, delete, list) |
| `pnpm exec prisma migrate reset` | Reset completo: borra todo, rehace las tablas y corre el seed |

## Problemas comunes

- **`DATABASE_URL no está definida`:** copia `.env.example` a `.env`.
- **Error 500 con `AUTH_SECRET no está definida`:** define `AUTH_SECRET` en `.env` (o `AUTH_DISABLED=true` solo en local).
- **Entro bien pero me devuelve al login:** sirves la app por http fuera de `localhost`; pon `AUTH_COOKIE_SECURE=false` o usa https.
- **No conecta a la base:** comprueba que Postgres esté corriendo (`docker compose ps`).
- **`Unknown field keyHint` (u otro campo nuevo):** el cliente de Prisma está desactualizado. Ejecuta `pnpm db:generate`, aplica `pnpm db:migrate` y reinicia `pnpm dev`.
- **"Credenciales inválidas" con `ADMIN_EMAIL`/`ADMIN_PASSWORD`:** solo el seed los usa y nunca pisa una cuenta existente. Revisa con `pnpm users list` y fija la contraseña con `pnpm users passwd <email>` (o `create`). Mínimo 12 caracteres.
- **El `.env` no surte efecto:** reinicia `pnpm dev`; en Docker recrea el contenedor (ver la tabla de Docker) y comprueba que la variable esté en `environment:` de `docker-compose.yml`.
- **`KEY_ENCRYPTION_SECRET no está definida` / "No se pudo descifrar la API key":** define el secreto (mínimo 32 caracteres). Si lo cambiaste después de guardar keys, no se pueden recuperar: vuelve a pegarlas en `/config`.
- **`docker compose up -d` no crea la app:** falta el perfil: `docker compose --profile app up -d --build`.
- **No aparecen modelos en el chat:** agrega la API key de un proveedor en `/config` o usa "Importar modelos".
- **Costos en 0:** los precios por millón de tokens se rellenan a mano en `/config`.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Este proyecto sigue el [código de conducta](CODE_OF_CONDUCT.md).

## Licencia

[Apache License 2.0](LICENSE). Ver también [NOTICE](NOTICE). Las marcas y assets de cada instalación no forman parte de este repositorio.
