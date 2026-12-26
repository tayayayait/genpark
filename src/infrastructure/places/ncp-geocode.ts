import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { RecommendedPlace } from "@/domain/types";
import { isFalsePositivePlaceWord, isFalsePositiveRoadWord } from "@/domain/place-insights";

interface VerifiedPlaceRecord {
  name: string;
  region: string;
  coords: [number, number];
  roadAddress: string;
  shortRoadAddress: string;
  jibunAddress: string | null;
}

interface VerifiedPlacesFile {
  generatedAt: string;
  geocoder: string;
  places: Record<string, VerifiedPlaceRecord>;
}

interface NcpGeocodeHit {
  coords: [number, number];
  roadAddress: string;
  jibunAddress: string | null;
  cachedAt: number;
}

export interface NcpReverseGeocodeHit {
  roadAddress: string;
  area1: string; // 시·도 (e.g. "경상북도")
  area2: string; // 시·군·구 (e.g. "안동시")
  area3: string; // 동·읍·면 (e.g. "옥동")
  cachedAt: number;
}

const VERIFIED_PATH = path.join(process.cwd(), "data", "verified-places.json");
const CACHE_DIR = path.join(process.cwd(), "data", "runtime-cache", "ncp-geocode");
const REVERSE_CACHE_DIR = path.join(process.cwd(), "data", "runtime-cache", "ncp-reverse");
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const memoryCache = new Map<string, NcpGeocodeHit | null>();
const reverseMemoryCache = new Map<string, NcpReverseGeocodeHit | null>();

/** Verified WGS84 [lng, lat] for major Korean subway/KTX stations nationwide (used when AI specifies "XX역 인근") */
const KOREAN_STATION_COORDS: Record<string, [number, number]> = {
  강남역: [127.027621, 37.497942],
  역삼역: [127.036456, 37.500622],
  선릉역: [127.048962, 37.504487],
  삼성역: [127.06316, 37.508844],
  신사역: [127.020114, 37.516334],
  논현역: [127.021415, 37.511093],
  신논현역: [127.02506, 37.504598],
  압구정역: [127.028461, 37.527072],
  압구정로데오역: [127.040534, 37.527381],
  강남구청역: [127.04128, 37.517179],
  청담역: [127.05335, 37.519365],
  대치역: [127.063164, 37.494612],
  교대역: [127.01408, 37.493415],
  서초역: [127.007703, 37.491897],
  양재역: [127.034631, 37.484147],
  고속터미널역: [127.004913, 37.504914],
  사당역: [126.981611, 37.47653],
  잠실역: [127.100159, 37.513261],
  석촌역: [127.106957, 37.505431],
  천호역: [127.12378, 37.538397],
  성수역: [127.055961, 37.544581],
  건대입구역: [127.070619, 37.540693],
  왕십리역: [127.037732, 37.561533],
  용산역: [126.964775, 37.529849],
  신용산역: [126.967894, 37.52917],
  삼각지역: [126.97311, 37.534777],
  숙대입구역: [126.972106, 37.54456],
  효창공원앞역: [126.961351, 37.539261],
  이촌역: [126.974383, 37.522272],
  홍대입구역: [126.923708, 37.557192],
  합정역: [126.913808, 37.549463],
  신촌역: [126.936893, 37.555134],
  공덕역: [126.951448, 37.544018],
  광화문역: [126.976511, 37.571026],
  종각역: [126.982923, 37.570161],
  명동역: [126.986325, 37.560989],
  여의도역: [126.924191, 37.521624],
  목동역: [126.864385, 37.526065],
  발산역: [126.837668, 37.558598],
  노원역: [127.061368, 37.655128],
  서울대입구역: [126.952739, 37.481247],
  신림역: [126.929715, 37.484201],
  서현역: [127.123544, 37.385126],
  수내역: [127.114264, 37.378455],
  정자역: [127.10812, 37.36706],
  미금역: [127.108914, 37.350077],
  야탑역: [127.128694, 37.411432],
  판교역: [127.111202, 37.394761],
  수원역: [127.000105, 37.265974],
  영통역: [127.071394, 37.251568],
  동탄역: [127.09565, 37.20034],
  부평역: [126.72487, 37.489493],
  해운대역: [129.158947, 35.163672],
  장산역: [129.176849, 35.169914],
  중동역: [129.168387, 35.166704],
  센텀시티역: [129.131747, 35.168899],
  서면역: [129.059574, 35.15774],
  광안역: [129.113168, 35.157916],
  수영역: [129.114198, 35.165227],
  범어역: [128.625194, 35.858958],
  수성구청역: [128.636319, 35.857695],
  수성시장역: [128.615693, 35.854087],
  범물역: [128.640958, 35.822679],
  대구은행역: [128.612296, 35.859994],
  신매역: [128.705804, 35.840203],
  반월당역: [128.593377, 35.864856],
  둔산역: [127.3879, 36.3519],
  시청역: [127.3845, 36.3504],
  대전시청역: [127.3845, 36.3504],
  탄방역: [127.384718, 36.345724],
  정부청사역: [127.381974, 36.35785],
  유성온천역: [127.341561, 36.353766],
  구미역: [128.330992, 36.12858],
  상무역: [126.848966, 35.153169],
};

const GENERIC_BRANCH_WORDS = new Set([
  "본점", "지점", "직영점", "1호점", "2호점", "3호점", "서울", "강남", "부산", "대구", "대전", "광주", "구미", "원주", "제주", "분당",
]);

let verifiedCache: VerifiedPlacesFile | null = null;

function loadVerifiedPlaces(): Record<string, VerifiedPlaceRecord> {
  if (verifiedCache) return verifiedCache.places;
  try {
    if (fs.existsSync(VERIFIED_PATH)) {
      verifiedCache = JSON.parse(fs.readFileSync(VERIFIED_PATH, "utf8")) as VerifiedPlacesFile;
      return verifiedCache.places || {};
    }
  } catch {
    // ignore corrupted file
  }
  return {};
}

export function hasNcpMapsGeocodingKey(): boolean {
  const id = process.env.NCP_MAPS_CLIENT_ID?.trim();
  const secret = process.env.NCP_MAPS_CLIENT_SECRET?.trim();
  return Boolean(id && id.length >= 5 && secret && secret.length >= 10);
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function normalizeNameKey(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

export function findVerifiedPlace(
  regionSlug: string,
  placeName: string
): VerifiedPlaceRecord | null {
  const table = loadVerifiedPlaces();
  const norm = normalizeNameKey(placeName);

  const exactKey = `${regionSlug}::${norm}`;
  if (table[exactKey]) return table[exactKey];

  const stem = norm
    .replace(/치과교정과치과의원|치과의원|치과병원|피부과의원|의원|병원/g, (m) =>
      m.startsWith("치과") ? "치과" : m.startsWith("피부과") ? "피부과" : ""
    )
    .trim();

  for (const [key, rec] of Object.entries(table)) {
    if (!key.startsWith(`${regionSlug}::`)) continue;
    const keyName = key.slice(regionSlug.length + 2);
    if (
      keyName === stem ||
      (stem.length >= 3 && (keyName.includes(stem) || stem.includes(keyName)))
    ) {
      return rec;
    }
  }

  return null;
}

/**
 * Extracts Korean road address accurately across ALL 17 provinces (including 전북특별자치도,
 * 강원특별자치도/강원도, 제주특별자치도/제주도, 세종특별자치시, and 2-level general districts like 전주시 완산구).
 */
export function extractRoadAddressCandidate(text: string): string | null {
  // Supports:
  //  - 세종특별자치시 (no middle 시/구/군) -> "세종특별자치시 한누리대로 2130"
  //  - 2-level cities with 일반구 -> "전북특별자치도 전주시 완산구 홍산로 245", "경기도 수원시 영통구 ..."
  //  - Standard provinces/metros -> "강원도 춘천시 중앙로 12", "서울특별시 강남구 테헤란로2길 27"
  const cityPrefix =
    "(?:(?:세종특별자치시|세종시|세종)\\s+|(?:서울특별시|서울|부산광역시|부산|대구광역시|대구|대전광역시|대전|인천광역시|인천|광주광역시|광주|울산광역시|울산|경기도|경기|경상북도|경북|경상남도|경남|충청북도|충북|충청남도|충남|전북특별자치도|전라북도|전북|전라남도|전남|강원특별자치도|강원도|강원|제주특별자치도|제주도|제주)\\s+[가-힣]+[시구군]\\s+(?:[가-힣]+구\\s+)?)";
  const gilTail = "(?![\\d-]|길|번길|안길|층|호|명|개|원|만|천|백|년|월|일|시|분|초|곳|회|점|위|평|세|건)";
  const mainTail = "(?![\\d-]|길|번길|안길|가(?![가-힣])|층|호|명|개|원|만|천|백|년|월|일|시|분|초|곳|회|점|위|평|세|건)";

  const patterns = [
    new RegExp(`(${cityPrefix}[가-힣]{2,10}\\d{0,2}(?:대로|로)\\s*\\d*(?:번|안)?길\\s+\\d+(?:-\\d+)?)${gilTail}`, "g"),
    new RegExp(`(${cityPrefix}[가-힣]{2,10}\\d{0,2}(?:대로|로)\\s+\\d+(?:-\\d+)?)${mainTail}`, "g"),
    new RegExp(`([가-힣]{2,10}\\d{0,2}(?:대로|로)\\s*\\d*(?:번|안)?길\\s+\\d+(?:-\\d+)?)${gilTail}`, "g"),
    new RegExp(`([가-힣]{2,10}\\d{0,2}(?:대로|로)\\s+\\d+(?:-\\d+)?)${mainTail}`, "g"),
  ];

  for (const regex of patterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const candidate = m[1].trim();
      if (!isFalsePositiveRoadWord(candidate)) return candidate;
    }
  }

  return null;
}

/**
 * Extracts real Korean neighborhood (`읍·면·리` / `동` / `가`), skipping verbs (`찾는다면`, `싶다면`, `알려주시면`, `구강악안면`).
 */
export function extractNeighborhoodCandidate(text: string): string | null {
  if (!text) return null;

  // 1. 읍/면 + 리 (e.g. "고아읍 문성리", "고아읍(문성)")
  const eupParen = text.match(/([가-힣]{2,4}(?:읍|면))\s*\(([가-힣]{2,4})\)/);
  if (eupParen?.[1] && !isFalsePositivePlaceWord(eupParen[1])) {
    return `${eupParen[1]} ${eupParen[2]}리`;
  }

  const eupRegex =
    /(?:^|[\s(·,|/])([가-힣]{2,4}(?:읍|면)(?:\s+[가-힣]{2,4}리)?)(?=$|[\s)·,|/에서쪽의과와는은이가을를도로만])/g;
  let m: RegExpExecArray | null;
  while ((m = eupRegex.exec(text)) !== null) {
    const candidate = m[1].trim();
    const head = candidate.split(/\s+/)[0];
    if (!isFalsePositivePlaceWord(head)) {
      return candidate;
    }
  }

  // 2. `한강로2가`, `수성동4가`
  const gaMatch = text.match(
    /(?:^|[\s(·,|/])([가-힣]{2,6}\d가)(?=$|[\s)·,|/에서쪽의과와는은이가을를도로만])/
  );
  if (gaMatch?.[1]) return gaMatch[1].trim();

  // 3. 행정동 / 법정동 (loops through ALL matches to bypass false positives!)
  const dongRegex =
    /(?:^|[\s(·,|/])([가-힣]{1,5}\d?동)(?=$|[\s)·,|/에서쪽의과와는은이가을를도로만])/g;
  while ((m = dongRegex.exec(text)) !== null) {
    const candidate = m[1].trim();
    if (!isFalsePositivePlaceWord(candidate)) {
      return candidate;
    }
  }

  return null;
}

/** Extracts potential neighborhood/station stem from branch name (e.g. "제이디짐 비산점" -> "비산", "팝의원 대전둔산본점" -> "둔산", "머슬마인드 강남구청점" -> "강남구청") */
function extractBranchLocationStems(placeName: string): string[] {
  const stems: string[] = [];

  // Pattern A: "... XX본점 / XX지점 / XX학원 / XX점" (non-greedy so "대전둔산본점" -> "대전둔산", NOT "대전둔산본"!)
  const branchMatch = placeName.match(/\s([가-힣]{2,6}?)(?:본점|지점|직영점|학원|점)$/);
  if (branchMatch?.[1]) {
    let raw = branchMatch[1];
    raw = raw.replace(/^(동부|서부|남부|북부|대전|서울|부산|대구|광주|구미|원주|수원|인천|제주)/, "");
    if (raw.length >= 2 && !GENERIC_BRANCH_WORDS.has(raw) && !raw.endsWith("역")) {
      stems.push(raw);
    }
  }

  // Pattern B: "... 대전둔산" (trailing neighborhood without 점)
  const cityDongMatch = placeName.match(/(?:대전|서울|부산|대구|광주|구미)([가-힣]{2,3})(?:본점|점)?$/);
  if (cityDongMatch?.[1] && !GENERIC_BRANCH_WORDS.has(cityDongMatch[1])) {
    stems.push(cityDongMatch[1]);
  }

  return Array.from(new Set(stems));
}

function findMatchedStation(
  text: string,
  districtCenter: [number, number]
): { name: string; coords: [number, number] } | null {
  for (const [stName, coords] of Object.entries(KOREAN_STATION_COORDS)) {
    if (text.includes(stName) && haversineKm(coords, districtCenter) <= 15) {
      return { name: stName, coords };
    }
  }
  return null;
}

function getCacheFile(queryKey: string): string {
  const hash = crypto.createHash("sha256").update(queryKey).digest("hex").slice(0, 20);
  return path.join(CACHE_DIR, `${hash}.json`);
}

function readCachedGeocode(queryKey: string): NcpGeocodeHit | null | undefined {
  if (memoryCache.has(queryKey)) return memoryCache.get(queryKey);
  try {
    const file = getCacheFile(queryKey);
    if (!fs.existsSync(file)) return undefined;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
      hit: NcpGeocodeHit | null;
      cachedAt: number;
    };
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) return undefined;
    memoryCache.set(queryKey, parsed.hit);
    return parsed.hit;
  } catch {
    return undefined;
  }
}

function writeCachedGeocode(queryKey: string, hit: NcpGeocodeHit | null): void {
  memoryCache.set(queryKey, hit);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      getCacheFile(queryKey),
      JSON.stringify({ hit, cachedAt: Date.now() }),
      "utf8"
    );
  } catch {
    // Non-fatal on read-only serverless FS
  }
}

export async function geocodeAddressWithNcp(
  addressQuery: string,
  nearCoords?: [number, number]
): Promise<NcpGeocodeHit | null> {
  const clientId = process.env.NCP_MAPS_CLIENT_ID?.trim();
  const clientSecret = process.env.NCP_MAPS_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !addressQuery.trim()) return null;

  const query = addressQuery.trim();
  const cacheKey = nearCoords
    ? `${query}@${nearCoords[0].toFixed(2)},${nearCoords[1].toFixed(2)}`
    : query;
  const cached = readCachedGeocode(cacheKey);
  if (cached !== undefined) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const coordParam = nearCoords ? `&coordinate=${nearCoords[0]},${nearCoords[1]}` : "";
    const res = await fetch(
      `https://maps.apigw.ntruss.com/map-geocode/v2/geocode?query=${encodeURIComponent(query)}${coordParam}`,
      {
        headers: {
          "X-NCP-APIGW-API-KEY-ID": clientId,
          "X-NCP-APIGW-API-KEY": clientSecret,
          Accept: "application/json",
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      writeCachedGeocode(cacheKey, null);
      return null;
    }

    const data = (await res.json()) as {
      addresses?: Array<{
        x?: string;
        y?: string;
        roadAddress?: string;
        jibunAddress?: string;
      }>;
    };
    const first = data.addresses?.[0];
    if (!first || !first.x || !first.y) {
      writeCachedGeocode(cacheKey, null);
      return null;
    }

    const lng = Number(first.x);
    const lat = Number(first.y);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      writeCachedGeocode(cacheKey, null);
      return null;
    }

    const coords: [number, number] = [Number(lng.toFixed(6)), Number(lat.toFixed(6))];

    // Strict 35km radius sanity guard so pins NEVER land in another city/province
    if (nearCoords && haversineKm(coords, nearCoords) > 35) {
      writeCachedGeocode(cacheKey, null);
      return null;
    }

    const hit: NcpGeocodeHit = {
      coords,
      roadAddress: first.roadAddress || first.jibunAddress || query,
      jibunAddress: first.jibunAddress || null,
      cachedAt: Date.now(),
    };
    writeCachedGeocode(cacheKey, hit);
    return hit;
  } catch {
    return null;
  }
}

function getReverseCacheFile(coordKey: string): string {
  const hash = crypto.createHash("sha256").update(coordKey).digest("hex").slice(0, 20);
  return path.join(REVERSE_CACHE_DIR, `${hash}.json`);
}

function readCachedReverse(coordKey: string): NcpReverseGeocodeHit | null | undefined {
  if (reverseMemoryCache.has(coordKey)) return reverseMemoryCache.get(coordKey);
  try {
    const file = getReverseCacheFile(coordKey);
    if (!fs.existsSync(file)) return undefined;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
      hit: NcpReverseGeocodeHit | null;
      cachedAt: number;
    };
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) return undefined;
    reverseMemoryCache.set(coordKey, parsed.hit);
    return parsed.hit;
  } catch {
    return undefined;
  }
}

function writeCachedReverse(coordKey: string, hit: NcpReverseGeocodeHit | null): void {
  reverseMemoryCache.set(coordKey, hit);
  try {
    fs.mkdirSync(REVERSE_CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      getReverseCacheFile(coordKey),
      JSON.stringify({ hit, cachedAt: Date.now() }),
      "utf8"
    );
  } catch {
    // Non-fatal on read-only FS
  }
}

/**
 * Resolves exact Korean official road address & administrative area (area1/area2/area3)
 * from [lng, lat] using NAVER Cloud Platform Reverse Geocoding API (30-day cached).
 */
export async function reverseGeocodeCoordsWithNcp(
  lng: number,
  lat: number
): Promise<NcpReverseGeocodeHit | null> {
  const clientId = process.env.NCP_MAPS_CLIENT_ID?.trim();
  const clientSecret = process.env.NCP_MAPS_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !Number.isFinite(lng) || !Number.isFinite(lat)) {
    return null;
  }

  const coordKey = `${lng.toFixed(5)},${lat.toFixed(5)}`;
  const cached = readCachedReverse(coordKey);
  if (cached !== undefined) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://maps.apigw.ntruss.com/map-reversegeocode/v2/gc?coords=${lng},${lat}&orders=roadaddr,addr&output=json`,
      {
        headers: {
          "X-NCP-APIGW-API-KEY-ID": clientId,
          "X-NCP-APIGW-API-KEY": clientSecret,
          Accept: "application/json",
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      writeCachedReverse(coordKey, null);
      return null;
    }

    const data = (await res.json()) as {
      results?: Array<{
        name?: string;
        region?: {
          area1?: { name?: string };
          area2?: { name?: string };
          area3?: { name?: string };
        };
        land?: {
          name?: string;
          number1?: string;
          number2?: string;
          addition0?: { value?: string };
        };
      }>;
    };

    const roadRes = data.results?.find((r) => r.name === "roadaddr");
    const addrRes = data.results?.find((r) => r.name === "addr");
    const picked = roadRes || addrRes;
    if (!picked?.region) {
      writeCachedReverse(coordKey, null);
      return null;
    }

    const area1 = (picked.region.area1?.name || "").trim();
    const area2 = (picked.region.area2?.name || "").trim();
    const area3 = (picked.region.area3?.name || "").trim();

    let roadAddress = "";
    if (roadRes?.land?.name) {
      const num = [roadRes.land.number1, roadRes.land.number2].filter(Boolean).join("-");
      const bldg = roadRes.land.addition0?.value?.trim();
      roadAddress = [area1, area2, roadRes.land.name, num, bldg ? bldg : null]
        .filter(Boolean)
        .join(" ");
    } else if (addrRes?.land?.number1) {
      const num = [addrRes.land.number1, addrRes.land.number2].filter(Boolean).join("-");
      roadAddress = [area1, area2, area3, num].filter(Boolean).join(" ");
    } else {
      roadAddress = [area1, area2, area3].filter(Boolean).join(" ");
    }

    if (!roadAddress) {
      writeCachedReverse(coordKey, null);
      return null;
    }

    const hit: NcpReverseGeocodeHit = {
      roadAddress,
      area1,
      area2,
      area3,
      cachedAt: Date.now(),
    };
    writeCachedReverse(coordKey, hit);
    return hit;
  } catch {
    return null;
  }
}

function buildRegionPrefix(province: string, regionName: string, shortName: string): string {
  const cleanProv = province.trim();
  const cleanName = regionName.trim();
  if (cleanName.startsWith(cleanProv)) return cleanName;
  if (cleanProv && cleanName && cleanProv !== cleanName) return `${cleanProv} ${cleanName}`;
  return cleanName || shortName;
}

/**
 * Multi-tier verified geocoding across ALL 75 Korean regions:
 *  - Tier 1A (exact): Pre-verified NCP building coordinates
 *  - Tier 1B (exact): Live NCP Geocode of extracted Korean road address (`신시로 69`, `테헤란로2길 27`, etc.)
 *  - Tier 2A (neighborhood): Live NCP Geocode of extracted `동/읍/면/리/가` (`형곡동`, `고아읍 문성리`, `한강로2가`)
 *  - Tier 2B (neighborhood): Live NCP Geocode of branch neighborhood (`비산점` -> `구미시 비산동`, `청담점` -> `강남구 청담동`)
 *  - Tier 2C (neighborhood): Verified Korean subway station coordinates (`강남역`, `미금역`, `장산역`, `센텀시티역`, `효창공원앞역`)
 *  - Tier 3 (unlocated): Honestly flagged unlocated — NEVER stacked on a fake city-center pin!
 */
export async function enrichPlacesWithNcpGeocode(params: {
  regionSlug: string;
  province: string;
  regionName: string;
  regionShortName: string;
  districtCenter: [number, number];
  places: RecommendedPlace[];
  /** When rendering a preview, report cache misses instead of waiting on live geocoding. */
  onCacheMiss?: () => void;
}): Promise<{
  places: RecommendedPlace[];
  anyGeocoded: boolean;
}> {
  const { regionSlug, province, regionName, regionShortName, districtCenter, places } = params;
  if (places.length === 0) return { places, anyGeocoded: false };

  const regionPrefix = buildRegionPrefix(province, regionName, regionShortName);
  let anyGeocoded = false;
  let uncachedCallsUsed = 0;
  const MAX_LIVE_CALLS_PER_LOAD = 28;
  const pending = new Map<string, Promise<NcpGeocodeHit | null>>();

  // Bounded live geocoder: uses disk/memory cache freely, caps brand-new network calls per request for snappy UX
  const budgetedGeocode = async (
    query: string,
    near: [number, number]
  ): Promise<NcpGeocodeHit | null> => {
    const cacheKey = `${query.trim()}@${near[0].toFixed(2)},${near[1].toFixed(2)}`;
    const cached = readCachedGeocode(cacheKey);
    if (cached !== undefined) return cached;
    if (params.onCacheMiss) {
      params.onCacheMiss();
      return null;
    }
    const existing = pending.get(cacheKey);
    if (existing) return existing;
    if (uncachedCallsUsed >= MAX_LIVE_CALLS_PER_LOAD) return null;
    uncachedCallsUsed += 1;
    const request = geocodeAddressWithNcp(query, near);
    pending.set(cacheKey, request);
    return request;
  };

  // Process in small batches of 6 so NCP API isn't flooded and top places always get first priority
  const enriched: RecommendedPlace[] = [];
  const BATCH_SIZE = 6;
  for (let start = 0; start < places.length; start += BATCH_SIZE) {
    const slice = places.slice(start, start + BATCH_SIZE);
    const batchOut = await Promise.all(
      slice.map(async (place) => {
        // Tier 1A: Pre-verified building coordinate registry
        const verified = findVerifiedPlace(regionSlug, place.name);
        if (verified) {
          anyGeocoded = true;
          const cleanHint =
            place.locationHint && !isFalsePositivePlaceWord(place.locationHint)
              ? place.locationHint
              : null;
          return {
            ...place,
            coords: verified.coords,
            coordAccuracy: "exact" as const,
            locationHint: cleanHint,
            roadAddress: verified.roadAddress,
          };
        }

        const fullText = `${place.rawLocationContext || ""} ${place.locationHint || ""} ${place.reasons.map((r) => r.quote).join(" ")}`;

        if (hasNcpMapsGeocodingKey()) {
          // Tier 1B: Live NCP Geocoding of road address extracted from AI response
          const roadCandidate = extractRoadAddressCandidate(fullText);
          if (roadCandidate) {
            const query =
              /서울|부산|대구|대전|인천|광주|울산|세종|경기|경북|경남|충북|충남|전북|전남|강원|제주/.test(
                roadCandidate
              )
                ? roadCandidate
                : `${regionPrefix} ${roadCandidate}`;
            const hit = await budgetedGeocode(query, districtCenter);
            if (hit) {
              anyGeocoded = true;
              return {
                ...place,
                coords: hit.coords,
                coordAccuracy: "exact" as const,
                roadAddress: hit.roadAddress,
              };
            }
          }

          // Tier 2A: Live NCP Geocoding of Korean Dong / Eup / Myeon / Ri / Ga
          const dongCandidate = extractNeighborhoodCandidate(fullText);
          if (dongCandidate) {
            const hit = await budgetedGeocode(
              `${regionPrefix} ${dongCandidate}`,
              districtCenter
            );
            if (hit) {
              anyGeocoded = true;
              return {
                ...place,
                coords: hit.coords,
                coordAccuracy: "neighborhood" as const,
                locationHint: dongCandidate,
                roadAddress: `${hit.roadAddress} 일대`,
              };
            }
          }

          // Tier 2B: Live NCP Geocoding of branch neighborhood stem (e.g. "비산점" -> "구미시 비산동", "구미인동점" -> "구미시 인동동", "강남구청점" -> "강남구청역")
          const branchStems = extractBranchLocationStems(place.name);
          for (const stem of branchStems) {
            for (const suffix of ["동", "읍", "면"]) {
              const hit = await budgetedGeocode(
                `${regionPrefix} ${stem}${suffix}`,
                districtCenter
              );
              if (hit) {
                anyGeocoded = true;
                return {
                  ...place,
                  coords: hit.coords,
                  coordAccuracy: "neighborhood" as const,
                  locationHint: `${stem}${suffix}`,
                  roadAddress: `${hit.roadAddress} 일대`,
                };
              }
            }
            const stationCoords = KOREAN_STATION_COORDS[`${stem}역`];
            if (stationCoords && haversineKm(stationCoords, districtCenter) <= 15) {
              anyGeocoded = true;
              return {
                ...place,
                coords: stationCoords,
                coordAccuracy: "neighborhood" as const,
                locationHint: `${stem}역 인근`,
                roadAddress: `${stem}역 인근`,
              };
            }
          }
        }

        // Tier 2C: Verified Korean subway station coords
        const station = findMatchedStation(`${place.name} ${fullText}`, districtCenter);
        if (station) {
          anyGeocoded = true;
          return {
            ...place,
            coords: station.coords,
            coordAccuracy: "neighborhood" as const,
            locationHint: `${station.name} 인근`,
            roadAddress: `${station.name} 인근`,
          };
        }

        // Tier 3: Honestly unlocated (clean hint if it had a false positive)
        return {
          ...place,
          locationHint:
            place.locationHint && !isFalsePositivePlaceWord(place.locationHint)
              ? place.locationHint
              : null,
        };
      })
    );
    enriched.push(...batchOut);
  }

  const sanitized = enriched.map(({ rawLocationContext: _drop, ...rest }) => rest);

  return { places: sanitized, anyGeocoded };
}
