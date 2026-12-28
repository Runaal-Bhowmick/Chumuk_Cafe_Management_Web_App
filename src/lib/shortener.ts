"use client";

export const DEFAULT_SPOO_API_KEY = "";

const SPOO_ENDPOINT = "https://spoo.me/api/v1/shorten";
const CACHE_STORAGE_KEY = "chumuk_spoo_short_urls_v1";

// Cache is populated dynamically from https://spoo.me/api/v1/shorten responses
const SEEDED_SHORT_URLS: Record<string, string> = {};

const inMemoryCache: Record<string, string> = { ...SEEDED_SHORT_URLS };
const inFlightRequests = new Map<string, Promise<string>>();

export type SpooApiKeyInput =
  | string
  | {
      primary?: string;
      backup1?: string;
      backup2?: string;
      spooApiKey?: string;
      spooApiKeyBackup1?: string;
      spooApiKeyBackup2?: string;
    };

export function resolveSpooKeyCandidates(input?: SpooApiKeyInput): string[] {
  const candidates: string[] = [];
  if (typeof input === "string" || input === undefined) {
    const k = (input || "").trim();
    if (k) candidates.push(k);
  } else {
    const primary = (input.primary ?? input.spooApiKey ?? "").trim();
    const backup1 = (input.backup1 ?? input.spooApiKeyBackup1 ?? "").trim();
    const backup2 = (input.backup2 ?? input.spooApiKeyBackup2 ?? "").trim();
    if (primary) candidates.push(primary);
    if (backup1) candidates.push(backup1);
    if (backup2) candidates.push(backup2);
  }
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const raw of candidates) {
    const clean = raw.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    unique.push(clean);
  }
  return unique;
}

function readPersistentCache(): Record<string, string> {
  if (typeof window === "undefined") return inMemoryCache;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return inMemoryCache;
    const parsed = JSON.parse(raw) as Record<string, string>;
    return { ...SEEDED_SHORT_URLS, ...parsed, ...inMemoryCache };
  } catch {
    return inMemoryCache;
  }
}

function saveToPersistentCache(longUrl: string, shortUrl: string) {
  inMemoryCache[longUrl] = shortUrl;
  if (typeof window === "undefined") return;
  try {
    const merged = { ...readPersistentCache(), [longUrl]: shortUrl };
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
}

export function isAlreadySpooShortUrl(url: string): boolean {
  return /^https?:\/\/(www\.)?spoo\.me\//i.test(url.trim());
}

export function getCachedShortUrl(longUrl?: string): string {
  const clean = String(longUrl || "").trim();
  if (!clean) return "";
  if (isAlreadySpooShortUrl(clean)) return clean;
  const cache = readPersistentCache();
  return cache[clean] || clean;
}

async function tryShortenWithKey(
  longUrl: string,
  key: string
): Promise<string | null> {
  try {
    const res = await fetch(SPOO_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ long_url: longUrl }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { short_url?: string };
    if (data?.short_url && typeof data.short_url === "string") {
      return data.short_url;
    }
    return null;
  } catch {
    return null;
  }
}

export async function shortenWithSpooMe(
  longUrl?: string,
  apiKeyInput?: SpooApiKeyInput
): Promise<string> {
  const clean = String(longUrl || "").trim();
  if (!clean) return "";
  if (isAlreadySpooShortUrl(clean)) return clean;

  const cache = readPersistentCache();
  if (cache[clean] && isAlreadySpooShortUrl(cache[clean])) {
    inMemoryCache[clean] = cache[clean];
    return cache[clean];
  }

  const keys = resolveSpooKeyCandidates(apiKeyInput);
  if (keys.length === 0) return clean;

  const flightKey = `${clean}::${keys.join(",")}`;
  const existingPromise = inFlightRequests.get(flightKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    for (const key of keys) {
      const shortUrl = await tryShortenWithKey(clean, key);
      if (shortUrl) {
        saveToPersistentCache(clean, shortUrl);
        return shortUrl;
      }
    }
    return clean;
  })().finally(() => {
    inFlightRequests.delete(flightKey);
  });

  inFlightRequests.set(flightKey, task);
  return task;
}
