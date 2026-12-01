"use client"

import { usePathname } from "next/navigation"

import { AppSidebar } from "@/components/app/app-sidebar"
import { Preferences } from "@/components/app/preferences"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

// Marco de la app (barra lateral + cabecera). /login se muestra sin marco, centrado.
// `footer` llega desde el layout (servidor) con el usuario y el botón de salir.
export function AppShell({
  children,
  footer,
}: {
  children: React.ReactNode
  footer: React.ReactNode
}) {
  const pathname = usePathname()

  if (pathname === "/login") {
    return (
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-4">
        <div className="absolute top-3 right-3">
          <Preferences />
        </div>
        {children}
      </div>
    )
  }

  return (
    <SidebarProvider className="h-full min-h-0 overflow-hidden">
      <AppSidebar footer={footer} />
      <SidebarInset className="min-h-0 overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
          <SidebarTrigger />
          <span className="text-sm font-medium"></span>
          <Preferences />
        </header>
        <div className="min-h-0 flex-1">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
