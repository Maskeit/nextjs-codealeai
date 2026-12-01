# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[Versionado Semántico](https://semver.org/lang/es/). Cada versión tiene un tag `vX.Y.Z`.

## [0.2.0] - 2026-12-01

### Añadido
- **Login** con lista blanca de usuarios (sin registro público): tabla `User`, sesión en cookie firmada,
  límite de intentos, `pnpm users …` y usuario inicial con `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- **Marca white-label** desde `brand/brand.json` (genérica por defecto).
- **Chat:** respuestas en Markdown, protocolo OpenAI Responses, importar modelos, saldo del proveedor,
  estimación de tokens y errores normalizados y traducidos.
- **Resultados:** exportar a PDF/CSV/JSON, guardar reportes y limpiar el historial.
- **Toasts** de sonner en lugar de `window.confirm`.
- **Versión** visible en la barra lateral y aviso de nueva versión (`UPDATE_CHECK=false` lo desactiva).

### Cambiado (⚠ requiere acción al actualizar desde 0.1.x)
- **Base de datos: SQLite → PostgreSQL.** Las migraciones se regeneraron; hay que crear la base nueva.
- **`AUTH_SECRET` es obligatoria** (o `AUTH_DISABLED=true` solo en desarrollo local).
- Licencia Apache-2.0.

## [0.1.0]
- Versión inicial: chat para comparar APIs y modelos, resultados de uso y costo.
