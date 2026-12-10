"use client"

import { useTransition } from "react"
import { PlusIcon, SaveIcon, Trash2Icon } from "lucide-react"

import { deleteModel, saveModel } from "@/app/config/actions"
import { useLang } from "@/components/LangProvider"
import { useConfirm } from "@/hooks/use-confirm"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useFormAction } from "@/hooks/use-form-action"
import type { ModelView } from "@/lib/providers"
import type { ModelProtocol } from "@/lib/protocols"
import { FormSelect } from "@/components/config/form-select"

interface ModelRowProps {
  providerId: string
  // Protocolos con endpoint configurado en el proveedor (el principal primero)
  protocols: ModelProtocol[]
  model?: ModelView
}

export const MODEL_GRID =
  "md:grid md:grid-cols-[minmax(14rem,2.2fr)_minmax(10rem,1.4fr)_6.5rem_6.5rem_8.5rem_4.5rem_auto] md:items-center"

// Una fila editable por modelo; sin `model` es la fila para añadir uno nuevo.
export function ModelRow({ providerId, protocols, model }: ModelRowProps) {
  const { t } = useLang()
  const confirm = useConfirm()
  const { state, pending, formRef, onSubmit } = useFormAction(saveModel)
  const [removing, startRemove] = useTransition()

  async function remove() {
    if (!model) return
    if (
      !(await confirm(
        t("config.models.delete_confirm", { name: model.displayName })
      ))
    ) {
      return
    }
    startRemove(() => deleteModel(model.id))
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className={`space-y-3 rounded-lg border bg-muted/20 p-3 md:space-y-0 md:gap-x-3 md:gap-y-2 md:p-2.5 ${MODEL_GRID}`}
    >
      <input type="hidden" name="id" value={model?.id ?? ""} />
      <input type="hidden" name="providerId" value={providerId} />
      <Input
        name="apiModelId"
        defaultValue={model?.apiModelId}
        placeholder={t("config.models.api_id_placeholder")}
        aria-label={t("config.models.api_id_label")}
        spellCheck={false}
        className="font-mono text-[13px]"
        required
      />
      <Input
        name="displayName"
        defaultValue={model?.displayName}
        placeholder={t("config.models.display_name_placeholder")}
        aria-label={t("config.models.display_name_label")}
      />
      <Input
        name="inputPricePerMTok"
        type="number"
        min="0"
        step="any"
        defaultValue={model?.inputPricePerMTok ?? 0}
        aria-label={t("config.models.input_price_label")}
      />
      <Input
        name="outputPricePerMTok"
        type="number"
        min="0"
        step="any"
        defaultValue={model?.outputPricePerMTok ?? 0}
        aria-label={t("config.models.output_price_label")}
      />
      <FormSelect
        name="protocol"
        defaultValue={model?.protocol ?? "default"}
        ariaLabel={t("config.models.protocol_label")}
        options={[
          { value: "default", label: t("config.models.protocol_default") },
          ...protocols.map((protocol) => ({
            value: protocol,
            label: t(`config.protocols.${protocol}`),
          })),
        ]}
      />
      <label className="flex items-center gap-2 text-sm text-muted-foreground md:justify-center">
        <input
          type="checkbox"
          name="supportsReasoningEffort"
          defaultChecked={model?.supportsReasoningEffort ?? false}
          aria-label={t("config.models.reasoning_label")}
          className="size-4 accent-primary"
        />
        <span className="md:hidden">{t("config.models.reasoning_label")}</span>
      </label>
      <div className="flex items-center gap-1">
        <Button
          type="submit"
          size="icon-sm"
          variant={model ? "outline" : "default"}
          disabled={pending}
          aria-label={model ? t("config.models.save") : t("config.models.add")}
        >
          {model ? <SaveIcon /> : <PlusIcon />}
        </Button>
        {model && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            disabled={removing}
            onClick={remove}
            aria-label={t("config.models.delete")}
          >
            <Trash2Icon />
          </Button>
        )}
      </div>
      <Input
        name="extraBody"
        defaultValue={model?.extraBody ?? ""}
        placeholder={t("config.models.extra_body_placeholder")}
        aria-label={t("config.models.extra_body_label")}
        spellCheck={false}
        className="font-mono text-xs md:col-span-7"
      />
      {state.status === "error" && (
        <p role="alert" className="text-xs text-destructive md:col-span-7">
          {t(`config.messages.${state.message}`)}
        </p>
      )}
    </form>
  )
}
