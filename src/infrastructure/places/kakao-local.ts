import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { RecommendedPlace } from "@/domain/types";

interface KakaoPlaceHit {
  coords: [number, number];
  roadAddress: string | null;
  phone: string | null;
  placeUrl: string | null;
  cachedAt: number;
}

const CACHE_DIR = path.join(process.cwd(), "data", "runtime-cache", "kakao-places");
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const memoryCache = new Map<string, KakaoPlaceHit | null>();

export function hasKakaoLocalApiKey(): boolean {
  const key = process.env.KAKAO_REST_API_KEY;
  return Boolean(key && key.trim().length > 10);
}

function getCacheFile(queryKey: string): string {
  const hash = crypto.createHash("sha256").update(queryKey).digest("hex").slice(0, 20);
  return path.join(CACHE_DIR, `${hash}.json`);
}

function readCachedHit(queryKey: string): KakaoPlaceHit | null | undefined {
  if (memoryCache.has(queryKey)) return memoryCache.get(queryKey);
  try {
    const file = getCacheFile(queryKey);
    if (!fs.existsSync(file)) return undefined;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
      hit: KakaoPlaceHit | null;
      cachedAt: number;
    };
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) return undefined;
    memoryCache.set(queryKey, parsed.hit);
    return parsed.hit;
  } catch {
    return undefined;
  }
}

function writeCachedHit(queryKey: string, hit: KakaoPlaceHit | null): void {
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

/**
 * Optional Kakao Local Keyword Search enrichment.
 * Automatically activates when KAKAO_REST_API_KEY is present in environment variables;
 * cleanly no-ops (0ms) when absent so Zero-Key mode works everywhere.
 */
async function lookupPlaceInKakao(
  regionShortName: string,
  placeName: string
): Promise<KakaoPlaceHit | null> {
  const apiKey = process.env.KAKAO_REST_API_KEY?.trim();
  if (!apiKey) return null;

  const query = `${regionShortName} ${placeName}`.trim();
  const cached = readCachedHit(query);
  if (cached !== undefined) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&size=1`,
      {
        headers: { Authorization: `KakaoAK ${apiKey}` },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      writeCachedHit(query, null);
      return null;
    }

    const data = (await res.json()) as {
      documents?: Array<{
        x?: string;
        y?: string;
        road_address_name?: string;
        address_name?: string;
        phone?: string;
        place_url?: string;
      }>;
    };
    const doc = data.documents?.[0];
    if (!doc || !doc.x || !doc.y) {
      writeCachedHit(query, null);
      return null;
    }

    const lng = Number(doc.x);
    const lat = Number(doc.y);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      writeCachedHit(query, null);
      return null;
    }

    const hit: KakaoPlaceHit = {
      coords: [lng, lat],
      roadAddress: doc.road_address_name || doc.address_name || null,
      phone: doc.phone || null,
      placeUrl: doc.place_url || null,
      cachedAt: Date.now(),
    };
    writeCachedHit(query, hit);
    return hit;
  } catch {
    return null;
  }
}

export async function enrichPlacesWithKakaoLocal(
  regionShortName: string,
  places: RecommendedPlace[]
): Promise<{
  places: RecommendedPlace[];
  provider: "kakao_local" | "genrank_builtin";
}> {
  if (!hasKakaoLocalApiKey() || places.length === 0) {
    return { places, provider: "genrank_builtin" };
  }

  let anyEnriched = false;
  const enriched = await Promise.all(
    places.map(async (place) => {
      const hit = await lookupPlaceInKakao(regionShortName, place.name);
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
          kakaoMapUrl: hit.placeUrl || place.externalLinks.kakaoMapUrl,
        },
      };
    })
  );

  return {
    places: enriched,
    provider: anyEnriched ? "kakao_local" : "genrank_builtin",
  };
}
