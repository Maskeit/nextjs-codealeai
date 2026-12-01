// Primera barrera de autenticación: comprueba la firma y caducidad de la cookie de sesión
// y redirige a /login (páginas) o responde 401 (API). Es una comprobación optimista: la
// verificación real del usuario (activo, existente) se hace en lib/auth/session.ts, en
// cada lectura de datos, acción y route handler.
import { NextResponse, type NextRequest } from "next/server"

import { isAuthEnabled, SESSION_COOKIE } from "@/lib/auth/config"
import { verifySessionToken } from "@/lib/auth/token"

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const isLogin = pathname === "/login"

  if (!isAuthEnabled()) {
    return isLogin ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next()
  }

  const userId = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)

  if (userId) {
    return isLogin ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next()
  }
  if (isLogin) return NextResponse.next()

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "unauthorized", status: 401 } },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    )
  }

  const url = new URL("/login", request.url)
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`)
  return NextResponse.redirect(url)
}

export const config = {
  // Se excluyen los estáticos de Next, los logos de la marca (los necesita /login)
  // y el manifest (el navegador lo pide sin cookies).
  matcher: ["/((?!_next/static|_next/image|brand/|favicon.ico|manifest.webmanifest).*)"],
}
