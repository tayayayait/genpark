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

type Upstream =
  | { ok: true; data: unknown; etag: string | null }
  | { ok: false; reason: "offline" | "quota" | "timeout" | "unavailable" | "empty" | "invalid" };

/** Shared transport. The server builds the endpoint; callers own validation and cache lifetimes. */
export async function requestGenRank(endpoint: string): Promise<Upstream> {
  const apiKey = process.env.GENRANK_API_KEY?.trim();
  if (!apiKey) return { ok: false, reason: "offline" };
  const guard = getGlobalQuotaGuard();
  return guard.singleflight<Upstream>(`genrank:${endpoint}`, async () => {
    if (!guard.tryConsume(1)) return { ok: false, reason: "quota" };
    const baseUrl = (process.env.GENRANK_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
    const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
        signal: controller.signal, cache: "no-store", redirect: "error",
      });
      guard.syncFromHeaders({
        limit: res.headers.get("x-quota-limit"),
        remaining: res.headers.get("x-quota-remaining"),
        monthLimit: res.headers.get("x-quota-month-limit"),
        monthRemaining: res.headers.get("x-quota-month-remaining"),
      });
      if (res.status === 429) return { ok: false, reason: "quota" };
      if (res.status === 204) return { ok: false, reason: "empty" };
      if (!res.ok) return { ok: false, reason: "unavailable" };
      const data: unknown = await res.json();
      return { ok: true, data, etag: res.headers.get("etag") };
    } catch (error) {
      if (controller.signal.aborted) return { ok: false, reason: "timeout" };
      return { ok: false, reason: error instanceof SyntaxError ? "invalid" : "unavailable" };
    } finally {
      clearTimeout(timeout);
    }
  });
}

// Existing brand and map callers keep their six-day cache and nullable API.
export async function fetchGenRankJson<T>(endpoint: string): Promise<T | null> {
  const cached = readCache<T>(endpoint);
  if (cached) return cached.data;
  const response = await requestGenRank(endpoint);
  if (!response.ok) return null;
  writeCache(endpoint, response.data, response.etag);
  return response.data as T;
}
