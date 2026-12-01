// Solo servidor. Capa de acceso a la sesión (Data Access Layer): toda lectura de datos
// o acción sensible debe pasar por requireUser() / requireApiUser(). El proxy solo
// comprueba la firma de la cookie; aquí además se verifica que el usuario siga activo.
import { cache } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { cookieSecure, isAuthEnabled, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/auth/config"
import { signSessionToken, verifySessionToken } from "@/lib/auth/token"
import { db } from "@/lib/db"
import { UpstreamError } from "@/lib/upstream/errors"

export interface SessionUser {
  id: string
  email: string
}

// Usuario sintético cuando la autenticación está desactivada (AUTH_DISABLED=true).
const DEV_USER: SessionUser = { id: "dev", email: "dev@local" }

// Una consulta por petición, aunque varios componentes pidan el usuario.
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isAuthEnabled()) return DEV_USER

  const userId = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value)
  if (!userId) return null

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, isActive: true },
  })
  return user?.isActive ? { id: user.id, email: user.email } : null
})

// Páginas y server actions: sin sesión válida redirige a /login.
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect("/login")
  return user
}

// Route handlers: sin sesión válida responde 401 con el formato de errores común.
export async function requireApiUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new UpstreamError("unauthorized", 401)
  return user
}

export async function createSession(userId: string) {
  ;(await cookies()).set(SESSION_COOKIE, await signSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  })
}

export async function destroySession() {
  ;(await cookies()).delete(SESSION_COOKIE)
}
