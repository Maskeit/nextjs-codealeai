// Cifrado en reposo de secretos (API keys de los proveedores): AES-256-GCM.
// Autocontenido a propósito (solo node:crypto): lo importan la app y prisma/seed.ts.
//
// La clave de cifrado sale de KEY_ENCRYPTION_SECRET (variable de entorno), nunca de la base
// de datos: un volcado o backup de PostgreSQL sin esa variable no revela las keys.
// Si pierdes KEY_ENCRYPTION_SECRET las keys guardadas no se pueden recuperar (se vuelven a
// pegar en /config). Formato guardado: "enc:v1:<iv>:<tag>:<texto cifrado>" (base64url).
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto"

const PREFIX = "enc:v1:"
const IV_LENGTH = 12
export const MIN_ENCRYPTION_SECRET_LENGTH = 32

// Falta KEY_ENCRYPTION_SECRET o es demasiado corta.
export class EncryptionConfigError extends Error {
  constructor() {
    super(
      "KEY_ENCRYPTION_SECRET no está definida o es demasiado corta (mínimo " +
        `${MIN_ENCRYPTION_SECRET_LENGTH} caracteres). Genera una con: openssl rand -base64 32`
    )
    this.name = "EncryptionConfigError"
  }
}

// No se pudo descifrar: valor dañado o KEY_ENCRYPTION_SECRET distinta a la usada al guardar.
export class DecryptionError extends Error {
  constructor() {
    super("No se pudo descifrar la API key: ¿cambió KEY_ENCRYPTION_SECRET desde que se guardó?")
    this.name = "DecryptionError"
  }
}

let cached: { secret: string; key: Buffer } | undefined

function getKey(): Buffer {
  const secret = process.env.KEY_ENCRYPTION_SECRET
  if (!secret || secret.length < MIN_ENCRYPTION_SECRET_LENGTH) throw new EncryptionConfigError()
  if (cached?.secret !== secret) {
    const key = Buffer.from(
      hkdfSync("sha256", secret, "ai-playground/secret-box/v1", "provider-api-key", 32)
    )
    cached = { secret, key }
  }
  return cached.key
}

export function isEncryptionConfigured(): boolean {
  const secret = process.env.KEY_ENCRYPTION_SECRET
  return Boolean(secret && secret.length >= MIN_ENCRYPTION_SECRET_LENGTH)
}

export function isEncrypted(stored: string): boolean {
  return stored.startsWith(PREFIX)
}

export function encryptSecret(plain: string): string {
  const key = getKey()
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${[iv, tag, data].map((part) => part.toString("base64url")).join(":")}`
}

// Un valor sin el prefijo es una key antigua en texto plano (antes del cifrado): se devuelve
// tal cual. El seed la cifra al arrancar, así que no debería llegar aquí en producción.
export function decryptSecret(stored: string): string {
  if (!isEncrypted(stored)) return stored
  const key = getKey()
  const [iv, tag, data] = stored.slice(PREFIX.length).split(":")
  if (!iv || !tag || !data) throw new DecryptionError()
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"))
    decipher.setAuthTag(Buffer.from(tag, "base64url"))
    return Buffer.concat([
      decipher.update(Buffer.from(data, "base64url")),
      decipher.final(),
    ]).toString("utf8")
  } catch {
    throw new DecryptionError()
  }
}

// Últimos 4 caracteres para reconocer la key en la UI. Se guarda aparte (columna keyHint)
// para no tener que descifrar nada al listar proveedores. Keys muy cortas no muestran pista.
export function keyHintOf(plain: string): string | null {
  return plain.length >= 8 ? plain.slice(-4) : null
}
