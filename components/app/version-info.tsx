import { VersionNotice } from "@/components/app/version-notice"
import { getUpdateInfo } from "@/lib/updates"
import { APP_VERSION, getAppCommit } from "@/lib/version"

// Servidor: resuelve la comprobación de actualizaciones y se la pasa al cliente.
export async function VersionInfo() {
  const update = await getUpdateInfo()
  return <VersionNotice version={APP_VERSION} commit={getAppCommit()} update={update} />
}
