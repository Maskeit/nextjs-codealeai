# Marca (white-label)

El core no contiene ninguna marca. Cada instalación define la suya aquí:

1. Copia `brand.example.json` a `brand.json` y edita los valores.
2. Pon tus assets (logos, icono) en esta carpeta, junto a `brand.json`.
   Las rutas de `logo.light`, `logo.dark` e `icon` son relativas a `brand/`.
3. Ejecuta `pnpm dev` o `pnpm build`: el script `brand:sync` copia los assets a
   `public/brand/` y genera `lib/generated/brand.json`.

`brand.json` y los assets propios están en `.gitignore`: no se suben al repo público.
Si falta un campo o un asset, se usa el valor genérico (`brand.example.json` y `default/`).

| Campo | Uso |
| --- | --- |
| `name` / `shortName` | Título, sidebar, manifest y textos (`{brand}` en los locales) |
| `description` | Metadata y manifest |
| `logo.light` / `logo.dark` | Logo del sidebar en modo claro / oscuro |
| `icon` | Favicon e icono del manifest (SVG o PNG) |
| `themeColor` / `backgroundColor` | Manifest |
| `storagePrefix` | Prefijo de las claves de localStorage |
| `repoUrl` | Enlace "ver en GitHub" de la página Acerca de |
