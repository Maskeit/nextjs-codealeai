// Solo servidor. Aviso de nueva versión: consulta los tags del repositorio del core en GitHub
// (API pública, sin token) y los compara con la versión instalada.
//
// - UPDATE_CHECK=false lo desactiva (no se hace ninguna petición externa).
// - UPDATE_CHECK_REPO=owner/repo cambia el repo consultado (por defecto, el de package.json).
// El resultado se guarda en memoria (1 h; 5 min si falló) y un fallo de red nunca rompe la página.
import { connection } from "next/server"

import { APP_VERSION, compareVersions, parseVersion } from "@/lib/version"
import pkg from "@/package.json"

export interface UpdateInfo {
  version: string
  url: string
}

function updateRepo(): string | undefined {
  const configured = process.env.UPDATE_CHECK_REPO?.trim()
  if (configured) return /^[\w.-]+\/[\w.-]+$/.test(configured) ? configured : undefined
  const url = typeof pkg.repository === "object" ? pkg.repository.url : pkg.repository
  return /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(url ?? "")?.[1]
}

const TTL_OK_MS = 60 * 60 * 1000
const TTL_ERROR_MS = 5 * 60 * 1000

// En globalThis para que sobreviva al hot reload en desarrollo.
const globalForUpdates = globalThis as unknown as {
  updateCache?: { repo: string; expiresAt: number; value: UpdateInfo | null }
}

async function fetchLatestTag(repo: string): Promise<UpdateInfo | null> {
  const response = await fetch(`https://api.github.com/repos/${repo}/tags?per_page=50`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "ai-playground-update-check",
    },
    signal: AbortSignal.timeout(4000),
  })
  if (!response.ok) throw new Error(`GitHub respondió ${response.status}`)

  const tags = (await response.json()) as { name?: unknown }[]
  const stable = tags
    .map((tag) => (typeof tag.name === "string" ? tag.name : ""))
    .filter((name) => parseVersion(name))
    .sort((a, b) => compareVersions(b, a))
  const latest = stable[0]
  if (!latest) return null
  return { version: latest.replace(/^v/, ""), url: `https://github.com/${repo}/releases/tag/${latest}` }
}

// Devuelve la versión más nueva si es posterior a la instalada; si no, o si falla, null.
export async function getUpdateInfo(): Promise<UpdateInfo | null> {
  if (process.env.UPDATE_CHECK === "false") return null
  const repo = updateRepo()
  if (!repo) return null

  await connection() // dato por petición: el build nunca hace la consulta externa
  const cached = globalForUpdates.updateCache
  if (cached && cached.repo === repo && cached.expiresAt > Date.now()) return cached.value

  let value: UpdateInfo | null = null
  let ttl = TTL_OK_MS
  try {
    const latest = await fetchLatestTag(repo)
    value = latest && compareVersions(latest.version, APP_VERSION) > 0 ? latest : null
  } catch (error) {
    ttl = TTL_ERROR_MS
    console.warn(
      "No se pudo comprobar si hay una versión nueva:",
      error instanceof Error ? error.message : error
    )
  }
  globalForUpdates.updateCache = { repo, expiresAt: Date.now() + ttl, value }
  return value
}
