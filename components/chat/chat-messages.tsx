"use client"

import { useState } from "react"

import { useLang } from "@/components/LangProvider"
import { Markdown } from "@/components/chat/markdown"
import { ChevronDownIcon } from "lucide-react"

import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Message, MessageContent, MessageGroup } from "@/components/ui/message"
import type { ModelMessage } from "@/lib/model-api"

export interface ChatEntry extends ModelMessage {
  id: string
  // Hilo de pensamiento del modelo (resumen del razonamiento), si lo envió
  reasoning?: string
}

interface QueueChatProps {
  messages: ChatEntry[]
  isStreaming: boolean
}

export function QueueChat({ messages, isStreaming }: QueueChatProps) {
  const { t } = useLang()

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <div className="max-w-md space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("chat.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("chat.subtitle")}
          </p>
        </div>
      </div>
    )
  }

  return (
    <MessageGroup className="mx-auto w-full max-w-3xl gap-6 py-6">
      {messages.map((message, index) => {
        const streamingResponse =
          isStreaming &&
          message.role === "assistant" &&
          index === messages.length - 1

        if (message.role === "user") {
          return (
            <Message key={message.id} align="end">
              <MessageContent className="max-w-[85%]">
                <Bubble align="end" variant="muted">
                  <BubbleContent className="whitespace-pre-wrap">
                    {message.content}
                  </BubbleContent>
                </Bubble>
              </MessageContent>
            </Message>
          )
        }

        return (
          <Message key={message.id}>
            <MessageContent className="max-w-full">
              {message.reasoning && (
                <Reasoning
                  text={message.reasoning}
                  // Abierto mientras piensa; se pliega solo al llegar la respuesta
                  thinking={streamingResponse && !message.content}
                />
              )}
              {message.content ? (
                <Markdown streaming={streamingResponse}>{message.content}</Markdown>
              ) : (
                !message.reasoning && (
                <div
                  aria-label={streamingResponse ? t("chat.generating") : undefined}
                  className="flex h-7 items-center gap-1"
                >
                  <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground" />
                  <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:150ms]" />
                  <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:300ms]" />
                </div>
                )
              )}
            </MessageContent>
          </Message>
        )
      })}
    </MessageGroup>
  )
}

function Reasoning({ text, thinking }: { text: string; thinking: boolean }) {
  const { t } = useLang()
  const [open, setOpen] = useState<boolean | undefined>(undefined)
  const isOpen = open ?? thinking

  return (
    <Collapsible open={isOpen} onOpenChange={setOpen} className="mb-2">
      <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <span className={thinking ? "animate-pulse" : undefined}>
          {thinking ? t("chat.thinking") : t("chat.thought")}
        </span>
        <ChevronDownIcon className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="mt-1 max-h-64 overflow-y-auto whitespace-pre-wrap border-l-2 pl-3 text-xs text-muted-foreground">
          {text}
        </p>
      </CollapsibleContent>
    </Collapsible>
  )
}
