// Sincroniza la marca: lee brand/brand.json (o brand.example.json), la mezcla con
// los valores genéricos, copia los assets a public/brand/ y genera
// lib/generated/brand.json, que importa lib/brand.ts.
// Se ejecuta en predev / prebuild (pnpm brand:sync).
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const brandDir = join(root, "brand")
const defaultsDir = join(brandDir, "default")
const publicDir = join(root, "public", "brand")
const outFile = join(root, "lib", "generated", "brand.json")

type Json = Record<string, unknown>

function readJson(path: string): Json {
  return JSON.parse(readFileSync(path, "utf8")) as Json
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function merge(base: Json, override: Json): Json {
  const result: Json = { ...base }
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined || value === null || value === "") continue
    result[key] = isObject(value) && isObject(base[key]) ? merge(base[key] as Json, value) : value
  }
  return result
}

const defaults = readJson(join(brandDir, "brand.example.json"))
const customPath = join(brandDir, "brand.json")
const hasCustom = existsSync(customPath)
const config = hasCustom ? merge(defaults, readJson(customPath)) : defaults

// Busca el asset junto a brand.json y, si no está, en brand/default/.
function resolveAsset(file: string, fallback: string): string {
  const candidates = [join(brandDir, file), join(defaultsDir, file), join(defaultsDir, fallback)]
  const found = candidates.find((path) => path.startsWith(brandDir) && existsSync(path))
  if (!found) throw new Error(`[brand] No se encontró el asset "${file}"`)
  return found
}

rmSync(publicDir, { recursive: true, force: true })
mkdirSync(publicDir, { recursive: true })

function publish(file: unknown, fallback: string): string {
  const source = resolveAsset(typeof file === "string" ? file : fallback, fallback)
  const name = basename(source)
  copyFileSync(source, join(publicDir, name))
  return `/brand/${name}`
}

const logo = isObject(config.logo) ? config.logo : {}
const output = {
  ...config,
  logo: {
    light: publish(logo.light, "logo-light.svg"),
    dark: publish(logo.dark, "logo-dark.svg"),
  },
  icon: publish(config.icon, "icon.svg"),
}

mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, `${JSON.stringify(output, null, 2)}\n`)
console.log(`[brand] ${String(config.name)} (${hasCustom ? "brand/brand.json" : "genérica"})`)
