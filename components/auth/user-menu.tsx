import { getSessionUser } from "@/lib/auth/session"
import { isAuthEnabled } from "@/lib/auth/config"
import { LogoutButton } from "@/components/auth/logout-button"

// Usuario actual y botón de salir (servidor). Sin autenticación (desarrollo) no se muestra.
export async function UserMenu() {
  if (!isAuthEnabled()) return null
  const user = await getSessionUser()
  if (!user) return null
  return <LogoutButton email={user.email} />
}
