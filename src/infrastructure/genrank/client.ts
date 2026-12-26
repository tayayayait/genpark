import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getGlobalQuotaGuard } from "./quota-guard";

const DEFAULT_BASE_URL = "https://www.genrank.com/api/v2";
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 6; // 6 days (weekly edition cadence)

interface CachedRecord<T> {
  cachedAt: number;
  etag?: string | null;
  data: T;
}

const memoryCache = new Map<string, CachedRecord<unknown>>();

function getCacheFilePath(endpoint: string): string {
  const hash = crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 24);
  return path.join(process.cwd(), "data", "runtime-cache", `${hash}.json`);
}

function readCache<T>(endpoint: string): CachedRecord<T> | null {
  const mem = memoryCache.get(endpoint) as CachedRecord<T> | undefined;
  if (mem && Date.now() - mem.cachedAt < CACHE_TTL_MS) {
    return mem;
  }
  try {
    const fp = getCacheFilePath(endpoint);
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, "utf8")) as CachedRecord<T>;
      if (Date.now() - parsed.cachedAt < CACHE_TTL_MS) {
        memoryCache.set(endpoint, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore read failure
  }
  return null;
}

function writeCache<T>(endpoint: string, data: T, etag?: string | null): void {
  const record: CachedRecord<T> = { cachedAt: Date.now(), etag, data };
  memoryCache.set(endpoint, record);
  try {
    const fp = getCacheFilePath(endpoint);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, JSON.stringify(record), "utf8");
  } catch {
    // Serverless read-only filesystem: memory cache still active
  }
}

export function getCacheEntryCount(): number {
  let diskCount = 0;
  try {
    const dir = path.join(process.cwd(), "data", "runtime-cache");
    if (fs.existsSync(dir)) {
      diskCount = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "quota-ledger.json").length;
    }
  } catch {
    // ignore
  }
  return Math.max(memoryCache.size, diskCount);
}

export function hasGenRankApiKey(): boolean {
  return Boolean(process.env.GENRANK_API_KEY && process.env.GENRANK_API_KEY.trim().length > 0);
}

/**
 * Server-side GenRank API v2 client with:
 * - L1 memory + L2 disk snapshot cache (6-day edition TTL)
 * - Singleflight request coalescing
 * - Atomic Quota Guard (prevents exhausting daily limits)
 * - 8s timeout + graceful null fallback on error
 */
export async function fetchGenRankJson<T>(endpoint: string): Promise<T | null> {
  const cached = readCache<T>(endpoint);
  if (cached) {
    return cached.data;
  }

  const apiKey = process.env.GENRANK_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const guard = getGlobalQuotaGuard();
  if (!guard.canConsume(1)) {
    return null;
  }

  return guard.singleflight<T | null>(`genrank:${endpoint}`, async () => {
    // Re-check cache after waiting on singleflight
    const rechecked = readCache<T>(endpoint);
    if (rechecked) return rechecked.data;

    if (!guard.tryConsume(1)) {
      return null;
    }

    const baseUrl = (process.env.GENRANK_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
    const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
      });

      guard.syncFromHeaders({
        limit: res.headers.get("x-quota-limit"),
        remaining: res.headers.get("x-quota-remaining"),
        monthLimit: res.headers.get("x-quota-month-limit"),
        monthRemaining: res.headers.get("x-quota-month-remaining"),
      });

      if (!res.ok) {
        return null;
      }

      const json = (await res.json()) as T;
      writeCache(endpoint, json, res.headers.get("etag"));
      return json;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  });
}
