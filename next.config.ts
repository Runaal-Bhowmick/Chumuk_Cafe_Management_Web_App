import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
  /\/+$/,
  ""
);

export default function createNextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    ...(isDev ? {} : { output: "export" as const }),
    trailingSlash: true,
    images: {
      unoptimized: true,
    },
    ...(rawBasePath ? { basePath: rawBasePath } : {}),
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
