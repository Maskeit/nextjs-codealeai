"use server"

import { revalidatePath } from "next/cache"

import { requireUser } from "@/lib/auth/session"
import { db } from "@/lib/db"
import { isProtocol } from "@/lib/protocols"
import { encryptSecret, isEncryptionConfigured, keyHintOf } from "@/lib/secret-box"

export interface ActionState {
  status: "idle" | "success" | "error"
  // Clave de config.messages.* (se traduce en el cliente)
  message: string
}

const ok = (message: string): ActionState => ({ status: "success", message })
const fail = (message: string): ActionState => ({ status: "error", message })

function text(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value.trim() : ""
}

function number(formData: FormData, name: string): number | undefined {
  const raw = text(formData, name)
  if (raw === "") return 0
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : undefined
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

// JSON objeto cualquiera (no array)
function isJsonObject(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
  } catch {
    return false
  }
}

// JSON objeto { "Header": "valor" }
function isValidExtraHeaders(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw)
    return (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      Object.values(parsed).every((value) => typeof value === "string")
    )
  } catch {
    return false
  }
}

function refresh() {
  revalidatePath("/config")
  revalidatePath("/")
}

function isUniqueError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  )
}

export async function saveProvider(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireUser()
  const id = text(formData, "id")
  const name = text(formData, "name")
  const protocol = text(formData, "protocol")
  const baseUrl = text(formData, "baseUrl").replace(/\/+$/, "")
  const apiKey = text(formData, "apiKey")
  const authHeader = text(formData, "authHeader")
  const authScheme = text(formData, "authScheme")
  const extraHeaders = text(formData, "extraHeaders")
  const maxTokens = Number(text(formData, "maxTokens") || 4096)

  if (!name) return fail("name_required")
  if (!isProtocol(protocol)) {
    return fail("invalid_protocol")
  }
  if (!isHttpUrl(baseUrl)) return fail("invalid_base_url")
  if (!authHeader) return fail("auth_header_required")
  if (!Number.isInteger(maxTokens) || maxTokens < 1) {
    return fail("invalid_max_tokens")
  }
  if (extraHeaders && !isValidExtraHeaders(extraHeaders)) {
    return fail("invalid_extra_headers")
  }

  // Sin KEY_ENCRYPTION_SECRET no se guarda ninguna key (nunca en texto plano).
  if (apiKey && !isEncryptionConfigured()) return fail("encryption_not_configured")

  const data = {
    name,
    protocol,
    baseUrl,
    authHeader,
    authScheme: authScheme || null,
    extraHeaders: extraHeaders || null,
    maxTokens,
    // Vacío = conservar la clave actual; borrar se hace con clearProviderKey.
    ...(apiKey ? { apiKey: encryptSecret(apiKey), keyHint: keyHintOf(apiKey) } : {}),
  }

  try {
    if (id) {
      await db.provider.update({ where: { id }, data })
    } else {
      const slug = slugify(name)
      if (!slug) return fail("name_needs_alphanumeric")
      await db.provider.create({ data: { ...data, slug } })
    }
  } catch (error) {
    if (isUniqueError(error)) return fail("provider_duplicate")
    return fail("provider_save_failed")
  }

  refresh()
  return ok(id ? "provider_saved" : "provider_created")
}

export async function setProviderActive(id: string, isActive: boolean) {
  await requireUser()
  await db.provider.update({ where: { id }, data: { isActive } })
  refresh()
}

export async function clearProviderKey(id: string) {
  await requireUser()
  await db.provider.update({ where: { id }, data: { apiKey: null, keyHint: null } })
  refresh()
}

export async function deleteProvider(id: string) {
  await requireUser()
  await db.provider.delete({ where: { id } })
  refresh()
}

// Endpoint adicional de un proveedor para otro protocolo.
export async function saveEndpoint(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireUser()
  const id = text(formData, "id")
  const providerId = text(formData, "providerId")
  const protocol = text(formData, "protocol")
  const baseUrl = text(formData, "baseUrl").replace(/\/+$/, "")
  const authHeader = text(formData, "authHeader")
  const authScheme = text(formData, "authScheme")
  const extraHeaders = text(formData, "extraHeaders")

  if (!isProtocol(protocol)) return fail("invalid_protocol")
  if (!isHttpUrl(baseUrl)) return fail("invalid_base_url")
  if (!authHeader) return fail("auth_header_required")
  if (extraHeaders && !isValidExtraHeaders(extraHeaders)) {
    return fail("invalid_extra_headers")
  }

  const data = {
    protocol,
    baseUrl,
    authHeader,
    authScheme: authScheme || null,
    extraHeaders: extraHeaders || null,
  }

  try {
    if (id) {
      await db.providerEndpoint.update({ where: { id }, data })
    } else {
      if (!providerId) return fail("provider_missing")
      const provider = await db.provider.findUnique({ where: { id: providerId } })
      if (!provider) return fail("provider_missing")
      // El protocolo principal ya está en el propio proveedor.
      if (provider.protocol === protocol) return fail("endpoint_is_primary")
      await db.providerEndpoint.create({ data: { ...data, providerId } })
    }
  } catch (error) {
    if (isUniqueError(error)) return fail("endpoint_duplicate")
    return fail("endpoint_save_failed")
  }

  refresh()
  return ok(id ? "endpoint_saved" : "endpoint_added")
}

export async function deleteEndpoint(id: string) {
  await requireUser()
  const endpoint = await db.providerEndpoint.delete({ where: { id } })
  // Los modelos que lo usaban vuelven al protocolo principal.
  await db.model.updateMany({
    where: { providerId: endpoint.providerId, protocol: endpoint.protocol },
    data: { protocol: null },
  })
  refresh()
}

export async function saveModel(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireUser()
  const id = text(formData, "id")
  const providerId = text(formData, "providerId")
  const apiModelId = text(formData, "apiModelId")
  const displayName = text(formData, "displayName") || apiModelId
  const inputPricePerMTok = number(formData, "inputPricePerMTok")
  const outputPricePerMTok = number(formData, "outputPricePerMTok")

  if (!apiModelId) return fail("model_id_required")
  if (inputPricePerMTok === undefined || outputPricePerMTok === undefined) {
    return fail("invalid_prices")
  }

  const supportsReasoningEffort = formData.get("supportsReasoningEffort") === "on"
  // "default" (o vacío) = protocolo principal del proveedor
  const protocolValue = text(formData, "protocol")
  const protocol = isProtocol(protocolValue) ? protocolValue : null
  const extraBody = text(formData, "extraBody")
  if (extraBody && !isJsonObject(extraBody)) return fail("invalid_extra_body")

  const data = {
    protocol,
    extraBody: extraBody || null,
    apiModelId,
    displayName,
    inputPricePerMTok,
    outputPricePerMTok,
    supportsReasoningEffort,
  }

  try {
    if (id) {
      await db.model.update({ where: { id }, data })
    } else {
      if (!providerId) return fail("provider_missing")
      await db.model.create({ data: { ...data, providerId } })
    }
  } catch (error) {
    if (isUniqueError(error)) return fail("model_duplicate")
    return fail("model_save_failed")
  }

  refresh()
  return ok(id ? "model_saved" : "model_added")
}

export async function deleteModel(id: string) {
  await requireUser()
  await db.model.delete({ where: { id } })
  refresh()
}

// Crea los modelos elegidos en "Importar modelos" (los que ya existen se omiten).
export async function importModels(
  providerId: string,
  models: { apiModelId: string; displayName: string }[]
): Promise<ActionState> {
  await requireUser()
  const data = models
    .map((model) => ({
      providerId,
      apiModelId: model.apiModelId.trim(),
      displayName: model.displayName.trim() || model.apiModelId.trim(),
    }))
    .filter((model) => model.apiModelId)
  if (!providerId || data.length === 0) return fail("import_empty")

  try {
    await db.model.createMany({ data, skipDuplicates: true })
  } catch {
    return fail("model_save_failed")
  }

  refresh()
  return ok("models_imported")
}
