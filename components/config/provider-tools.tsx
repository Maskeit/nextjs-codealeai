"use client"

import { useState, useTransition } from "react"
import { DownloadIcon, RefreshCwIcon, WalletIcon } from "lucide-react"

import { importModels } from "@/app/config/actions"
import { useLang } from "@/components/LangProvider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getModelErrorMessage } from "@/lib/model-api"
import {
  fetchBalance,
  fetchRemoteModels,
  isUnsupportedEndpoint,
  type BalanceView,
  type RemoteModel,
} from "@/lib/provider-api"
import type { ProviderView } from "@/lib/providers"

type BalanceState =
  | { status: "idle" | "loading" | "unsupported" }
  | { status: "ok"; value: BalanceView }
  | { status: "error"; message: string }

// Saldo de la cuenta (GET /users/me/balance), a pedido para no gastar peticiones.
export function ProviderBalance({ provider }: { provider: ProviderView }) {
  const { t } = useLang()
  const [state, setState] = useState<BalanceState>({ status: "idle" })

  if (!provider.hasKey || provider.protocol === "anthropic") return null

  async function load() {
    setState({ status: "loading" })
    try {
      setState({ status: "ok", value: await fetchBalance(provider.id) })
    } catch (error) {
      setState(
        isUnsupportedEndpoint(error)
          ? { status: "unsupported" }
          : { status: "error", message: getModelErrorMessage(error, t) }
      )
    }
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={state.status === "loading"}
        onClick={load}
      >
        {state.status === "ok" ? <RefreshCwIcon /> : <WalletIcon />}
        {t("config.tools.balance")}
      </Button>
      {state.status === "ok" && (
        <Badge variant="secondary">
          {state.value.available === null
            ? t("config.tools.balance_unknown")
            : `${state.value.available.toLocaleString(undefined, { maximumFractionDigits: 4 })}${
                state.value.currency ? ` ${state.value.currency}` : ""
              }`}
        </Badge>
      )}
      {state.status === "unsupported" && (
        <span className="text-xs text-muted-foreground">
          {t("config.tools.balance_unsupported")}
        </span>
      )}
      {state.status === "error" && (
        <span role="alert" className="text-xs text-destructive">
          {state.message}
        </span>
      )}
    </div>
  )
}

// Lista los modelos del proveedor (GET /models) para darlos de alta de una vez.
export function ImportModels({ provider }: { provider: ProviderView }) {
  const { t } = useLang()
  const [models, setModels] = useState<RemoteModel[] | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)
  const [saving, startSaving] = useTransition()

  if (!provider.hasKey) return null

  const existing = new Set(provider.models.map((model) => model.apiModelId))
  const available = models?.filter((model) => !existing.has(model.id)) ?? []

  async function load() {
    setLoading(true)
    setMessage(null)
    try {
      setModels(await fetchRemoteModels(provider.id))
      setSelected(new Set())
    } catch (error) {
      setModels(null)
      setMessage({ error: true, text: getModelErrorMessage(error, t) })
    } finally {
      setLoading(false)
    }
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function save() {
    const chosen = available
      .filter((model) => selected.has(model.id))
      .map((model) => ({ apiModelId: model.id, displayName: model.displayName }))
    startSaving(async () => {
      const result = await importModels(provider.id, chosen)
      setMessage({
        error: result.status === "error",
        text: t(`config.messages.${result.message}`),
      })
      if (result.status === "success") {
        setModels(null)
        setSelected(new Set())
      }
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={loading} onClick={load}>
          <DownloadIcon />
          {t("config.tools.import_models")}
        </Button>
        {message && (
          <span
            role={message.error ? "alert" : "status"}
            className={message.error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
          >
            {message.text}
          </span>
        )}
      </div>

      {models && (
        <div className="rounded-lg border p-3">
          {available.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("config.tools.import_none")}</p>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>{t("config.tools.import_hint", { count: available.length })}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSelected(
                      selected.size === available.length
                        ? new Set()
                        : new Set(available.map((model) => model.id))
                    )
                  }
                >
                  {selected.size === available.length
                    ? t("config.tools.select_none")
                    : t("config.tools.select_all")}
                </Button>
              </div>
              <ul className="max-h-56 space-y-1 overflow-y-auto text-sm">
                {available.map((model) => (
                  <li key={model.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-muted">
                      <input
                        type="checkbox"
                        checked={selected.has(model.id)}
                        onChange={() => toggle(model.id)}
                      />
                      <span className="font-mono text-xs">{model.id}</span>
                      {model.displayName !== model.id && (
                        <span className="text-xs text-muted-foreground">{model.displayName}</span>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={saving || selected.size === 0}
                  onClick={save}
                >
                  {t("config.tools.import_selected", { count: selected.size })}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setModels(null)}>
                  {t("config.tools.cancel")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
