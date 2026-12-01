# Cómo contribuir

¡Gracias por tu interés! Este repositorio es el **core** open source (Apache-2.0)
de una herramienta white-label para probar y comparar APIs de modelos de IA.

## Reglas del core

- **Sin marca en el código.** Nombre, logos, iconos y colores se leen de
  `brand/brand.json` a través de `lib/brand.ts`. En los locales usa `{brand}`.
  Nunca subas assets de un cliente: `/brand` está en `.gitignore`.
- **Base de datos solo con Prisma.** PostgreSQL vía `@prisma/adapter-pg`. Evita
  raw queries; si cambias `prisma/schema.prisma`, incluye la migración.
- **Secretos solo en el servidor.** Las API keys nunca deben llegar al navegador.
  `lib/db.ts` y `lib/upstream/*` son solo de servidor.
- **i18n.** Todo texto visible va en `locales/es.json` y `locales/en.json`.
  Los errores devuelven un `code` que el cliente traduce con `errors.<code>`.

## Entorno de desarrollo

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm db:generate && pnpm db:migrate && pnpm db:seed
pnpm dev
```

## Flujo

1. Abre un issue para cambios grandes antes de empezar.
2. Crea una rama desde `main` (`feat/...`, `fix/...`).
3. Asegúrate de que `pnpm lint` y `pnpm build` pasan.
4. Abre un PR siguiendo la plantilla.

Al contribuir aceptas que tu aporte se publique bajo la licencia Apache-2.0
(sección 5 de `LICENSE`).

## Publicar una versión (mantenedores)

1. Actualiza `CHANGELOG.md` y sube `version` en `package.json` (SemVer: cambios que rompen → major; funcionalidades → minor; arreglos → patch).
2. Haz commit en `main` y crea el tag: `git tag vX.Y.Z && git push origin main vX.Y.Z`.
3. Cada repo de deploy decide cuándo adoptarla cambiando su `CORE_REF` a ese tag. Las instalaciones que ya corren muestran el aviso de nueva versión al detectar el tag.
