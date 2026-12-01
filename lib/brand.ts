// Marca de la instalación. La genera `pnpm brand:sync` (predev / prebuild) a
// partir de brand/brand.json; ver brand/README.md. Seguro en cliente y servidor.
import generated from "@/lib/generated/brand.json"

export interface Brand {
  name: string
  shortName: string
  description: string
  // Rutas públicas (/brand/...)
  logo: { light: string; dark: string }
  icon: string
  themeColor: string
  backgroundColor: string
  storagePrefix: string
  repoUrl: string
}

const DEFAULT_BRAND: Brand = {
  name: "AI Playground",
  shortName: "Playground",
  description: "",
  logo: { light: "/brand/logo-light.svg", dark: "/brand/logo-dark.svg" },
  icon: "/brand/icon.svg",
  themeColor: "#ffffff",
  backgroundColor: "#ffffff",
  storagePrefix: "aiplayground",
  repoUrl: "",
}

const data = generated as Partial<Brand>

export const brand: Brand = {
  ...DEFAULT_BRAND,
  ...data,
  logo: { ...DEFAULT_BRAND.logo, ...data.logo },
}
