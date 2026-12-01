"use client"

import { useLang } from "@/components/LangProvider"

// Versión instalada y, si existe, aviso de una versión más nueva (enlaza a GitHub).
export function VersionNotice({
  version,
  commit,
  update,
}: {
  version: string
  commit: string | null
  update: { version: string; url: string } | null
}) {
  const { t } = useLang()

  return (
    <div className="space-y-0.5 px-2 pb-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
      <p title={commit ? `${version} · ${commit}` : version}>
        {t("version.label", { version })}
        {commit && <span className="ml-1 font-mono opacity-70">{commit}</span>}
      </p>
      {update && (
        <a
          href={update.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block font-medium text-primary underline-offset-2 hover:underline"
        >
          {t("version.available", { version: update.version })}
        </a>
      )}
    </div>
  )
}
