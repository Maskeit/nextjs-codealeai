"use client"

import { toast } from "sonner"

import { useLang } from "@/components/LangProvider"

// Reemplazo de window.confirm con un toast de sonner.
// const confirm = useConfirm(); if (await confirm("¿Seguro?")) { ... }
// Resuelve true solo si se pulsa el botón de confirmar; cerrar el toast o
// cancelar resuelve false.
export function useConfirm() {
  const { t } = useLang()

  return function confirm(
    message: string,
    options: { confirmLabel?: string; cancelLabel?: string } = {}
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false
      const settle = (value: boolean) => {
        if (settled) return
        settled = true
        resolve(value)
      }

      toast.warning(message, {
        duration: Infinity,
        closeButton: false,
        action: {
          label: options.confirmLabel ?? t("common.confirm"),
          onClick: () => settle(true),
        },
        cancel: {
          label: options.cancelLabel ?? t("common.cancel"),
          onClick: () => settle(false),
        },
        onDismiss: () => settle(false),
        onAutoClose: () => settle(false),
      })
    })
  }
}
