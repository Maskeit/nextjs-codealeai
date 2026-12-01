import type { MetadataRoute } from "next"

import { brand } from "@/lib/brand"

function iconType(src: string): string {
  if (src.endsWith(".svg")) return "image/svg+xml"
  if (src.endsWith(".ico")) return "image/x-icon"
  return "image/png"
}

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.shortName,
    description: brand.description,
    start_url: "/",
    display: "standalone",
    background_color: brand.backgroundColor,
    theme_color: brand.themeColor,
    icons: [{ src: brand.icon, sizes: "any", type: iconType(brand.icon) }],
  }
}
