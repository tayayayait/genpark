import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { RecommendedPlace } from "@/domain/types";

interface NaverPlaceHit {
  coords: [number, number]; // [lng, lat] WGS84
  roadAddress: string | null;
  phone: string | null;
  officialUrl: string | null;
  category: string | null;
  cachedAt: number;
}

const CACHE_DIR = path.join(process.cwd(), "data", "runtime-cache", "naver-places");
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const memoryCache = new Map<string, NaverPlaceHit | null>();

export function hasNaverLocalApiKey(): boolean {
  const id = process.env.NAVER_CLIENT_ID?.trim();
  const secret = process.env.NAVER_CLIENT_SECRET?.trim();
  return Boolean(id && id.length > 4 && secret && secret.length > 4);
}

/**
 * Converts Naver Local Search API v1 (post-2023-08 WGS84 * 10^7) mapx/mapy strings
 * into validated [lng, lat] coordinates inside South Korea.
 */
export function parseNaverWgs84Coords(
  mapx?: string | number | null,
  mapy?: string | number | null
): [number, number] | null {
  if (mapx === null || mapx === undefined || mapy === null || mapy === undefined) {
    return null;
  }
  const rawX = Number(String(mapx).trim());
  const rawY = Number(String(mapy).trim());
  if (!Number.isFinite(rawX) || !Number.isFinite(rawY) || rawX <= 0 || rawY <= 0) {
    return null;
  }

  // Naver v1/search/local.json returns WGS84 * 10,000,000 (e.g. 1270276000, 374979000)
  const lng = rawX > 1000 ? rawX / 10_000_000 : rawX;
  const lat = rawY > 1000 ? rawY / 10_000_000 : rawY;

  // Validate bounds strictly within South Korea (filters out legacy TM128 or invalid values)
  if (lng < 124.0 || lng > 132.5 || lat < 32.5 || lat > 39.0) {
    return null;
  }
  return [Number(lng.toFixed(6)), Number(lat.toFixed(6))];
}

function getCacheFile(queryKey: string): string {
  const hash = crypto.createHash("sha256").update(queryKey).digest("hex").slice(0, 20);
  return path.join(CACHE_DIR, `${hash}.json`);
}

function readCachedHit(queryKey: string): NaverPlaceHit | null | undefined {
  if (memoryCache.has(queryKey)) return memoryCache.get(queryKey);
  try {
    const file = getCacheFile(queryKey);
    if (!fs.existsSync(file)) return undefined;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
      hit: NaverPlaceHit | null;
      cachedAt: number;
    };
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) return undefined;
    memoryCache.set(queryKey, parsed.hit);
    return parsed.hit;
  } catch {
    return undefined;
  }
}

function writeCachedHit(queryKey: string, hit: NaverPlaceHit | null): void {
  memoryCache.set(queryKey, hit);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      getCacheFile(queryKey),
      JSON.stringify({ hit, cachedAt: Date.now() }),
      "utf8"
    );
  } catch {
    // Non-fatal in read-only serverless filesystem
  }
}

function stripHtmlTags(s: string): string {
  return s.replace(/<[^>]+>/g, "").trim();
}

/**
 * Queries Naver Search Local API (`https://openapi.naver.com/v1/search/local.json`)
 * for exact WGS84 coordinates, road address, telephone, and official website.
 * Cached persistently for 14 days so repeated user visits cost 0 API calls.
 */
async function lookupPlaceInNaver(
  regionShortName: string,
  placeName: string
): Promise<NaverPlaceHit | null> {
  const clientId = process.env.NAVER_CLIENT_ID?.trim();
  const clientSecret = process.env.NAVER_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const query = `${regionShortName} ${placeName}`.trim();
  const cached = readCachedHit(query);
  if (cached !== undefined) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://openapi.naver.com/v1/search/local.json?query=${encodeURIComponent(query)}&display=3&sort=comment`,
      {
        headers: {
          "X-Naver-Client-Id": clientId,
          "X-Naver-Client-Secret": clientSecret,
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      writeCachedHit(query, null);
      return null;
    }

    const data = (await res.json()) as {
      items?: Array<{
        title?: string;
        link?: string;
        category?: string;
        telephone?: string;
        address?: string;
        roadAddress?: string;
        mapx?: string;
        mapy?: string;
      }>;
    };

    const items = data.items || [];
    if (items.length === 0) {
      writeCachedHit(query, null);
      return null;
    }

    // Prefer the item whose cleaned title best matches placeName
    const normalizedTarget = placeName.replace(/\s+/g, "").toLowerCase();
    const best =
      items.find((it) =>
        stripHtmlTags(it.title || "")
          .replace(/\s+/g, "")
          .toLowerCase()
          .includes(normalizedTarget.slice(0, Math.min(4, normalizedTarget.length)))
      ) || items[0];

    const coords = parseNaverWgs84Coords(best.mapx, best.mapy);
    if (!coords) {
      writeCachedHit(query, null);
      return null;
    }

    const cleanLink = best.link?.trim() || null;
    const hit: NaverPlaceHit = {
      coords,
      roadAddress: best.roadAddress?.trim() || best.address?.trim() || null,
      phone: best.telephone?.trim() || null,
      officialUrl: cleanLink && /^https?:\/\//i.test(cleanLink) ? cleanLink : null,
      category: best.category?.trim() || null,
      cachedAt: Date.now(),
    };

    writeCachedHit(query, hit);
    return hit;
  } catch {
    return null;
  }
}

export async function enrichPlacesWithNaverLocal(
  regionShortName: string,
  places: RecommendedPlace[]
): Promise<{
  places: RecommendedPlace[];
  provider: "naver_local" | "genrank_builtin";
}> {
  if (!hasNaverLocalApiKey() || places.length === 0) {
    return { places, provider: "genrank_builtin" };
  }

  let anyEnriched = false;
  const enriched = await Promise.all(
    places.map(async (place) => {
      const hit = await lookupPlaceInNaver(regionShortName, place.name);
      if (!hit) return place;
      anyEnriched = true;
      return {
        ...place,
        coords: hit.coords,
        coordAccuracy: "exact" as const,
        roadAddress: hit.roadAddress,
        phone: hit.phone,
        externalLinks: {
          ...place.externalLinks,
          officialUrl: place.externalLinks.officialUrl || hit.officialUrl,
        },
      };
    })
  );

  return {
    places: enriched,
    provider: anyEnriched ? "naver_local" : "genrank_builtin",
  };
}
