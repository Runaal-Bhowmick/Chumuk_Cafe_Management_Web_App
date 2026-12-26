export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
  /\/+$/,
  ""
);

export function withBasePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (!BASE_PATH) return normalized;
  if (
    normalized === BASE_PATH ||
    normalized.startsWith(`${BASE_PATH}/`)
  ) {
    return normalized;
  }
  return `${BASE_PATH}${normalized}`;
}
