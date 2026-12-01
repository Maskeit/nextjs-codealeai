// Solo servidor. Límite de intentos de login por email, en memoria.
// Se aplica igual exista o no el email (no revela qué cuentas existen) y se reinicia
// al reiniciar el servidor. Suficiente para una sola instancia; con varias réplicas
// habría que moverlo a la base de datos o a Redis.
const MAX_FAILURES = 5
const WINDOW_MS = 15 * 60 * 1000

interface Entry {
  failures: number
  resetAt: number
}

const globalForLimit = globalThis as unknown as { loginAttempts?: Map<string, Entry> }
const attempts = (globalForLimit.loginAttempts ??= new Map<string, Entry>())

function current(key: string, now: number): Entry | undefined {
  const entry = attempts.get(key)
  if (entry && entry.resetAt <= now) {
    attempts.delete(key)
    return undefined
  }
  return entry
}

// Minutos restantes de bloqueo, o 0 si puede intentar.
export function lockedMinutes(key: string, now = Date.now()): number {
  const entry = current(key, now)
  if (!entry || entry.failures < MAX_FAILURES) return 0
  return Math.max(1, Math.ceil((entry.resetAt - now) / 60_000))
}

export function recordFailure(key: string, now = Date.now()) {
  const entry = current(key, now)
  if (entry) entry.failures += 1
  else attempts.set(key, { failures: 1, resetAt: now + WINDOW_MS })

  // Evita que el mapa crezca sin límite con emails inventados.
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k)
  }
}

export function clearFailures(key: string) {
  attempts.delete(key)
}
