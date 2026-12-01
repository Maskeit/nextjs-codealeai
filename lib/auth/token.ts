// Token de sesión: JWT HS256 firmado con AUTH_SECRET. Compatible con el proxy.
import { jwtVerify, SignJWT } from "jose"

import { getAuthSecret, SESSION_TTL_SECONDS } from "@/lib/auth/config"

export async function signSessionToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getAuthSecret())
}

// Devuelve el id de usuario si la firma y la caducidad son válidas; si no, null.
export async function verifySessionToken(token: string | undefined): Promise<string | null> {
  // Fuera del try: si falta AUTH_SECRET debe fallar con un error claro, no parecer "sin sesión".
  const secret = getAuthSecret()
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] })
    return typeof payload.sub === "string" ? payload.sub : null
  } catch {
    return null
  }
}
