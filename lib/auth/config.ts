// Configuración de autenticación (seguro en proxy, servidor y scripts).
//
// - Por defecto la autenticación está ACTIVADA y exige AUTH_SECRET.
// - AUTH_DISABLED=true la desactiva (solo para desarrollo local).
export const SESSION_COOKIE = "session"
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 días

export function isAuthEnabled(): boolean {
  return process.env.AUTH_DISABLED !== "true"
}

// Clave HMAC de las sesiones. Genérala con: openssl rand -base64 32
export function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET
  if (!secret || secret.length < 32) {
    throw new Error(
      "AUTH_SECRET no está definida o es demasiado corta (mínimo 32 caracteres). " +
        "Genera una con: openssl rand -base64 32 — o define AUTH_DISABLED=true solo en desarrollo."
    )
  }
  return new TextEncoder().encode(secret)
}

// Secure por defecto en producción; AUTH_COOKIE_SECURE=false permite http en una red local.
export function cookieSecure(): boolean {
  const override = process.env.AUTH_COOKIE_SECURE
  if (override === "true" || override === "false") return override === "true"
  return process.env.NODE_ENV === "production"
}
