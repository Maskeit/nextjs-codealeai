import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Salida mínima para Docker: .next/standalone solo incluye los archivos que el servidor usa.
  output: "standalone",
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
