"use client"

import { useTransition } from "react"
import { PlusIcon, SaveIcon, Trash2Icon } from "lucide-react"

import { deleteEndpoint, saveEndpoint } from "@/app/config/actions"
import { useLang } from "@/components/LangProvider"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { FormSelect } from "@/components/config/form-select"
import { useConfirm } from "@/hooks/use-confirm"
import { useFormAction } from "@/hooks/use-form-action"
import type { EndpointView } from "@/lib/providers"
import { PROTOCOLS, type ModelProtocol } from "@/lib/protocols"

interface EndpointRowProps {
  providerId: string
  // Protocolo principal del proveedor (no se puede repetir como adicional)
  primaryProtocol: ModelProtocol
  endpoint?: EndpointView
}

// Un endpoint adicional por protocolo; sin `endpoint` es el formulario para añadir uno.
export function EndpointRow({ providerId, primaryProtocol, endpoint }: EndpointRowProps) {
  const { t } = useLang()
  const confirm = useConfirm()
  const { state, pending, formRef, onSubmit } = useFormAction(saveEndpoint)
  const [removing, startRemove] = useTransition()
  const available = PROTOCOLS.filter((protocol) => protocol !== primaryProtocol)

  async function remove() {
    if (!endpoint) return
    if (!(await confirm(t("config.endpoints.delete_confirm", { protocol: endpoint.protocol })))) {
      return
    }
    startRemove(() => deleteEndpoint(endpoint.id))
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="grid gap-4 rounded-lg border bg-muted/20 p-4 lg:grid-cols-[11rem_minmax(0,2fr)_10rem_7rem_minmax(0,1.5fr)]"
    >
      <input type="hidden" name="id" value={endpoint?.id ?? ""} />
      <input type="hidden" name="providerId" value={providerId} />
      <div className="contents">
        <Field>
          <FieldLabel>{t("config.provider.protocol")}</FieldLabel>
          <FormSelect
            name="protocol"
            defaultValue={endpoint?.protocol ?? available[0]}
            options={available.map((protocol) => ({
              value: protocol,
              label: t(`config.protocols.${protocol}`),
            }))}
          />
        </Field>
        <Field>
          <FieldLabel>{t("config.provider.base_url")}</FieldLabel>
          <Input
            name="baseUrl"
            type="url"
            defaultValue={endpoint?.baseUrl}
            placeholder={t("config.provider.base_url_placeholder")}
            spellCheck={false}
            required
          />
        </Field>
      </div>
      <div className="contents">
        <Field>
          <FieldLabel>{t("config.provider.auth_header")}</FieldLabel>
          <Input
            name="authHeader"
            defaultValue={endpoint?.authHeader ?? "Authorization"}
            spellCheck={false}
            required
          />
        </Field>
        <Field>
          <FieldLabel>{t("config.provider.auth_scheme")}</FieldLabel>
          <Input
            name="authScheme"
            defaultValue={endpoint ? (endpoint.authScheme ?? "") : "Bearer"}
            placeholder={t("config.provider.auth_scheme_placeholder")}
            spellCheck={false}
          />
        </Field>
        <Field>
          <FieldLabel>{t("config.provider.extra_headers")}</FieldLabel>
          <Input
            name="extraHeaders"
            defaultValue={endpoint?.extraHeaders ?? ""}
            placeholder='{"anthropic-version":"2023-06-01"}'
            spellCheck={false}
          />
        </Field>
      </div>
      <div className="flex items-center gap-2 lg:col-span-5">
        <Button type="submit" size="sm" variant={endpoint ? "outline" : "default"} disabled={pending}>
          {endpoint ? <SaveIcon /> : <PlusIcon />}
          {endpoint ? t("config.endpoints.save") : t("config.endpoints.add")}
        </Button>
        {endpoint && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            disabled={removing}
            onClick={remove}
          >
            <Trash2Icon />
            {t("config.endpoints.delete")}
          </Button>
        )}
        {state.status === "error" && (
          <span role="alert" className="text-xs text-destructive">
            {t(`config.messages.${state.message}`)}
          </span>
        )}
      </div>
    </form>
  )
}
