"use client"

import { code } from "@streamdown/code"
import { Streamdown } from "streamdown"

import { cn } from "@/lib/utils"

// Markdown de las respuestas del modelo. Streamdown tolera bloques sin cerrar
// mientras llega el stream; skipHtml evita renderizar HTML crudo del modelo.
export function Markdown({
  children,
  streaming = false,
  className,
}: {
  children: string
  streaming?: boolean
  className?: string
}) {
  return (
    <Streamdown
      className={cn("markdown space-y-4 leading-7 break-words", className)}
      plugins={{ code }}
      isAnimating={streaming}
      skipHtml
    >
      {children}
    </Streamdown>
  )
}
