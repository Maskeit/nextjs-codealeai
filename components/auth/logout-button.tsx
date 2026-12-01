"use client"

import { LogOutIcon } from "lucide-react"

import { logout } from "@/lib/auth/actions"
import { useLang } from "@/components/LangProvider"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

export function LogoutButton({ email }: { email: string }) {
  const { t } = useLang()

  return (
    <form action={logout}>
      <p
        className="truncate px-2 pb-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden"
        title={email}
      >
        {email}
      </p>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton type="submit" tooltip={t("auth.logout")}>
            <LogOutIcon />
            <span>{t("auth.logout")}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </form>
  )
}
