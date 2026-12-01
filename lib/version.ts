// Versión de la app (seguro en servidor). La versión sale de package.json; el commit lo
// incrusta el build de Docker con --build-arg APP_COMMIT (ver Dockerfile).
import pkg from "@/package.json"

export const APP_VERSION: string = pkg.version

export function getAppCommit(): string | null {
  const commit = process.env.APP_COMMIT?.trim()
  return commit ? commit.slice(0, 7) : null
}

// "v1.2.3" -> [1, 2, 3]; undefined si no es una versión estable x.y.z.
export function parseVersion(value: string): [number, number, number] | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim())
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined
}

// >0 si a es más nueva que b. Las que no son x.y.z cuentan como 0.0.0.
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a) ?? [0, 0, 0]
  const right = parseVersion(b) ?? [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] - right[i]
  }
  return 0
}
