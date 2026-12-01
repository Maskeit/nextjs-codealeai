"use server"

import { redirect } from "next/navigation"

import { MAX_PASSWORD_LENGTH, hashPassword, verifyPassword } from "@/lib/auth/password"
import { clearFailures, lockedMinutes, recordFailure } from "@/lib/auth/rate-limit"
import { createSession, destroySession } from "@/lib/auth/session"
import { isAuthEnabled } from "@/lib/auth/config"
import { db } from "@/lib/db"

export interface LoginState {
  // Clave de auth.errors.* (se traduce en el cliente)
  error: string | null
  params?: Record<string, string>
  // Para no vaciar el campo de email tras un error
  email: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Hash de relleno: si el email no existe se verifica igualmente, para que el tiempo
// de respuesta no delate qué cuentas existen.
let dummyHash: Promise<string> | undefined
const getDummyHash = () => (dummyHash ??= hashPassword("dummy-password-for-timing"))

// Solo rutas internas ("/algo"): evita redirecciones abiertas con "//evil.com" o "https://…".
function safeNext(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") return "/"
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/"
  if (value.startsWith("/login")) return "/"
  return value
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!isAuthEnabled()) redirect("/")

  const rawEmail = formData.get("email")
  const password = formData.get("password")
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : ""
  const fail = (error: string, params?: Record<string, string>): LoginState => ({
    error,
    params,
    email,
  })

  if (!EMAIL_PATTERN.test(email) || typeof password !== "string" || !password) {
    return fail("missing_fields")
  }
  if (password.length > MAX_PASSWORD_LENGTH) return fail("invalid_credentials")

  const locked = lockedMinutes(email)
  if (locked > 0) return fail("too_many_attempts", { minutes: String(locked) })

  const user = await db.user.findUnique({ where: { email } })
  const valid = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()))

  if (!user || !user.isActive || !valid) {
    recordFailure(email)
    return fail("invalid_credentials")
  }

  clearFailures(email)
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  await createSession(user.id)
  redirect(safeNext(formData.get("next")))
}

export async function logout() {
  await destroySession()
  redirect("/login")
}
