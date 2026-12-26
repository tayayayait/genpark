/**
 * Coordinates [longitude, latitude] and display metadata for all 75 active measured
 * regions in GenRank.com Korean Index (/api/v2/regions?language=ko).
 */
export interface RegionGeoPoint {
  slug: string;
  shortName: string;
  province: string;
  coords: [number, number]; // [lng, lat]
  isMetroArea: boolean; // 서울·경기·인천 수도권 여부
}

export const KOREA_REGION_GEO: Record<string, RegionGeoPoint> = {
  // 광역시·특별자치시·도 단위 (8)
  busan: { slug: "busan", shortName: "부산", province: "부산광역시", coords: [129.0756, 35.1796], isMetroArea: false },
  daegu: { slug: "daegu", shortName: "대구", province: "대구광역시", coords: [128.6014, 35.8714], isMetroArea: false },
  daejeon: { slug: "daejeon", shortName: "대전", province: "대전광역시", coords: [127.3845, 36.3504], isMetroArea: false },
  gwangju: { slug: "gwangju", shortName: "광주", province: "광주광역시", coords: [126.8526, 35.1595], isMetroArea: false },
  incheon: { slug: "incheon", shortName: "인천", province: "인천광역시", coords: [126.7052, 37.4563], isMetroArea: true },
  jeju: { slug: "jeju", shortName: "제주", province: "제주특별자치도", coords: [126.5312, 33.4996], isMetroArea: false },
  sejong: { slug: "sejong", shortName: "세종", province: "세종특별자치시", coords: [127.289, 36.48], isMetroArea: false },
  ulsan: { slug: "ulsan", shortName: "울산", province: "울산광역시", coords: [129.3114, 35.5384], isMetroArea: false },

  // 서울 25개 자치구 (25)
  "seoul-gangnam": { slug: "seoul-gangnam", shortName: "강남구", province: "서울특별시", coords: [127.0473, 37.5172], isMetroArea: true },
  "seoul-seocho": { slug: "seoul-seocho", shortName: "서초구", province: "서울특별시", coords: [127.0324, 37.4837], isMetroArea: true },
  "seoul-songpa": { slug: "seoul-songpa", shortName: "송파구", province: "서울특별시", coords: [127.1059, 37.5145], isMetroArea: true },
  "seoul-mapo": { slug: "seoul-mapo", shortName: "마포구", province: "서울특별시", coords: [126.9018, 37.5663], isMetroArea: true },
  "seoul-yongsan": { slug: "seoul-yongsan", shortName: "용산구", province: "서울특별시", coords: [126.9905, 37.5326], isMetroArea: true },
  "seoul-jongno": { slug: "seoul-jongno", shortName: "종로구", province: "서울특별시", coords: [126.9794, 37.573], isMetroArea: true },
  "seoul-jung": { slug: "seoul-jung", shortName: "서울 중구", province: "서울특별시", coords: [126.9979, 37.5641], isMetroArea: true },
  "seoul-seongdong": { slug: "seoul-seongdong", shortName: "성동구", province: "서울특별시", coords: [127.0369, 37.5633], isMetroArea: true },
  "seoul-gwangjin": { slug: "seoul-gwangjin", shortName: "광진구", province: "서울특별시", coords: [127.0823, 37.5385], isMetroArea: true },
  "seoul-dongdaemun": { slug: "seoul-dongdaemun", shortName: "동대문구", province: "서울특별시", coords: [127.0398, 37.5744], isMetroArea: true },
  "seoul-jungnang": { slug: "seoul-jungnang", shortName: "중랑구", province: "서울특별시", coords: [127.0927, 37.6066], isMetroArea: true },
  "seoul-seongbuk": { slug: "seoul-seongbuk", shortName: "성북구", province: "서울특별시", coords: [127.0167, 37.5891], isMetroArea: true },
  "seoul-gangbuk": { slug: "seoul-gangbuk", shortName: "강북구", province: "서울특별시", coords: [127.0257, 37.6396], isMetroArea: true },
  "seoul-dobong": { slug: "seoul-dobong", shortName: "도봉구", province: "서울특별시", coords: [127.0471, 37.6688], isMetroArea: true },
  "seoul-nowon": { slug: "seoul-nowon", shortName: "노원구", province: "서울특별시", coords: [127.0568, 37.6542], isMetroArea: true },
  "seoul-eunpyeong": { slug: "seoul-eunpyeong", shortName: "은평구", province: "서울특별시", coords: [126.9291, 37.6027], isMetroArea: true },
  "seoul-seodaemun": { slug: "seoul-seodaemun", shortName: "서대문구", province: "서울특별시", coords: [126.9368, 37.5791], isMetroArea: true },
  "seoul-yangcheon": { slug: "seoul-yangcheon", shortName: "양천구", province: "서울특별시", coords: [126.8664, 37.5169], isMetroArea: true },
  "seoul-gangseo": { slug: "seoul-gangseo", shortName: "서울 강서구", province: "서울특별시", coords: [126.8495, 37.551], isMetroArea: true },
  "seoul-guro": { slug: "seoul-guro", shortName: "구로구", province: "서울특별시", coords: [126.8874, 37.4954], isMetroArea: true },
  "seoul-geumcheon": { slug: "seoul-geumcheon", shortName: "금천구", province: "서울특별시", coords: [126.8955, 37.4569], isMetroArea: true },
  "seoul-yeongdeungpo": { slug: "seoul-yeongdeungpo", shortName: "영등포구", province: "서울특별시", coords: [126.8962, 37.5264], isMetroArea: true },
  "seoul-dongjak": { slug: "seoul-dongjak", shortName: "동작구", province: "서울특별시", coords: [126.9393, 37.5124], isMetroArea: true },
  "seoul-gwanak": { slug: "seoul-gwanak", shortName: "관악구", province: "서울특별시", coords: [126.9516, 37.4784], isMetroArea: true },
  "seoul-gangdong": { slug: "seoul-gangdong", shortName: "강동구", province: "서울특별시", coords: [127.1238, 37.5301], isMetroArea: true },

  // 경기·인천 주요 시군구 (20)
  "gg-bundang": { slug: "gg-bundang", shortName: "분당", province: "경기도", coords: [127.1219, 37.3827], isMetroArea: true },
  "gg-suwon": { slug: "gg-suwon", shortName: "수원", province: "경기도", coords: [127.0286, 37.2636], isMetroArea: true },
  "gg-yongin": { slug: "gg-yongin", shortName: "용인", province: "경기도", coords: [127.1775, 37.2411], isMetroArea: true },
  "gg-dongtan": { slug: "gg-dongtan", shortName: "동탄(화성)", province: "경기도", coords: [127.0772, 37.2009], isMetroArea: true },
  "gg-ilsan": { slug: "gg-ilsan", shortName: "일산(고양)", province: "경기도", coords: [126.77, 37.6584], isMetroArea: true },
  "gg-bucheon": { slug: "gg-bucheon", shortName: "부천", province: "경기도", coords: [126.766, 37.5034], isMetroArea: true },
  "gg-ansan": { slug: "gg-ansan", shortName: "안산", province: "경기도", coords: [126.8309, 37.3219], isMetroArea: true },
  "gg-anyang": { slug: "gg-anyang", shortName: "안양 동안", province: "경기도", coords: [126.9568, 37.3943], isMetroArea: true },
  "gg-gimpo": { slug: "gg-gimpo", shortName: "김포", province: "경기도", coords: [126.7156, 37.6152], isMetroArea: true },
  "gg-gunpo": { slug: "gg-gunpo", shortName: "군포", province: "경기도", coords: [126.9352, 37.3617], isMetroArea: true },
  "gg-guri": { slug: "gg-guri", shortName: "구리", province: "경기도", coords: [127.1296, 37.5943], isMetroArea: true },
  "gg-gwangmyeong": { slug: "gg-gwangmyeong", shortName: "광명", province: "경기도", coords: [126.8644, 37.4786], isMetroArea: true },
  "gg-hanam": { slug: "gg-hanam", shortName: "하남", province: "경기도", coords: [127.2148, 37.5393], isMetroArea: true },
  "gg-namyangju": { slug: "gg-namyangju", shortName: "남양주", province: "경기도", coords: [127.2165, 37.636], isMetroArea: true },
  "gg-paju": { slug: "gg-paju", shortName: "파주", province: "경기도", coords: [126.78, 37.7599], isMetroArea: true },
  "gg-pyeongtaek": { slug: "gg-pyeongtaek", shortName: "평택", province: "경기도", coords: [127.1129, 36.9921], isMetroArea: true },
  "gg-siheung": { slug: "gg-siheung", shortName: "시흥", province: "경기도", coords: [126.803, 37.38], isMetroArea: true },
  "gg-uijeongbu": { slug: "gg-uijeongbu", shortName: "의정부", province: "경기도", coords: [127.0338, 37.7381], isMetroArea: true },
  "incheon-bupyeong": { slug: "incheon-bupyeong", shortName: "인천 부평", province: "인천광역시", coords: [126.7219, 37.5074], isMetroArea: true },
  "incheon-songdo": { slug: "incheon-songdo", shortName: "인천 송도", province: "인천광역시", coords: [126.647, 37.3826], isMetroArea: true },

  // 지방 주요 도시 및 핵심 상권구 (22)
  "busan-haeundae": { slug: "busan-haeundae", shortName: "부산 해운대", province: "부산광역시", coords: [129.1636, 35.1631], isMetroArea: false },
  "busan-seomyeon": { slug: "busan-seomyeon", shortName: "부산 서면", province: "부산광역시", coords: [129.0596, 35.1578], isMetroArea: false },
  "daegu-suseong": { slug: "daegu-suseong", shortName: "대구 수성", province: "대구광역시", coords: [128.6306, 35.8582], isMetroArea: false },
  "daejeon-dunsan": { slug: "daejeon-dunsan", shortName: "대전 둔산", province: "대전광역시", coords: [127.3786, 36.3519], isMetroArea: false },
  "gwangju-sangmu": { slug: "gwangju-sangmu", shortName: "광주 상무", province: "광주광역시", coords: [126.8515, 35.1525], isMetroArea: false },
  cheonan: { slug: "cheonan", shortName: "천안", province: "충청남도", coords: [127.1522, 36.8151], isMetroArea: false },
  asan: { slug: "asan", shortName: "아산", province: "충청남도", coords: [127.0025, 36.7898], isMetroArea: false },
  cheongju: { slug: "cheongju", shortName: "청주", province: "충청북도", coords: [127.4898, 36.6424], isMetroArea: false },
  chuncheon: { slug: "chuncheon", shortName: "춘천", province: "강원특별자치도", coords: [127.73, 37.8813], isMetroArea: false },
  wonju: { slug: "wonju", shortName: "원주", province: "강원특별자치도", coords: [127.9202, 37.3422], isMetroArea: false },
  gangneung: { slug: "gangneung", shortName: "강릉", province: "강원특별자치도", coords: [128.8761, 37.7519], isMetroArea: false },
  jeonju: { slug: "jeonju", shortName: "전주", province: "전북특별자치도", coords: [127.148, 35.8242], isMetroArea: false },
  iksan: { slug: "iksan", shortName: "익산", province: "전북특별자치도", coords: [126.9576, 35.9483], isMetroArea: false },
  mokpo: { slug: "mokpo", shortName: "목포", province: "전라남도", coords: [126.3922, 34.8118], isMetroArea: false },
  suncheon: { slug: "suncheon", shortName: "순천", province: "전라남도", coords: [127.4872, 34.9506], isMetroArea: false },
  yeosu: { slug: "yeosu", shortName: "여수", province: "전라남도", coords: [127.6622, 34.7604], isMetroArea: false },
  pohang: { slug: "pohang", shortName: "포항", province: "경상북도", coords: [129.3435, 36.019], isMetroArea: false },
  gumi: { slug: "gumi", shortName: "구미", province: "경상북도", coords: [128.3446, 36.1195], isMetroArea: false },
  changwon: { slug: "changwon", shortName: "창원", province: "경상남도", coords: [128.6811, 35.228], isMetroArea: false },
  gimhae: { slug: "gimhae", shortName: "김해", province: "경상남도", coords: [128.8894, 35.2285], isMetroArea: false },
  jinju: { slug: "jinju", shortName: "진주", province: "경상남도", coords: [128.1076, 35.18], isMetroArea: false },
  yangsan: { slug: "yangsan", shortName: "양산", province: "경상남도", coords: [129.0372, 35.335], isMetroArea: false },
};

export type MacroRegionId =
  | "seoul"
  | "metro_gg_incheon"
  | "busan_ulsan_gn"
  | "daegu_gb"
  | "daejeon_chungcheong"
  | "gwangju_jeolla"
  | "gangwon_jeju";

export interface MacroRegionGroup {
  id: MacroRegionId;
  label: string;
  shortLabel: string;
  provinces: string[];
}

/** 7 intuitive nationwide regional blocks covering all 75 active Korean districts equally */
export const KOREA_MACRO_REGIONS: MacroRegionGroup[] = [
  { id: "seoul", label: "서울", shortLabel: "서울", provinces: ["서울특별시"] },
  { id: "metro_gg_incheon", label: "경기·인천", shortLabel: "경기·인천", provinces: ["경기도", "인천광역시"] },
  {
    id: "busan_ulsan_gn",
    label: "부산·울산·경남",
    shortLabel: "부울경",
    provinces: ["부산광역시", "울산광역시", "경상남도"],
  },
  { id: "daegu_gb", label: "대구·경북", shortLabel: "대구·경북", provinces: ["대구광역시", "경상북도"] },
  {
    id: "daejeon_chungcheong",
    label: "대전·세종·충청",
    shortLabel: "충청·대전",
    provinces: ["대전광역시", "세종특별자치시", "충청남도", "충청북도"],
  },
  {
    id: "gwangju_jeolla",
    label: "광주·전라",
    shortLabel: "호남·광주",
    provinces: ["광주광역시", "전북특별자치도", "전라남도"],
  },
  {
    id: "gangwon_jeju",
    label: "강원·제주",
    shortLabel: "강원·제주",
    provinces: ["강원특별자치도", "제주특별자치도"],
  },
];

export function getMacroRegionIdForProvince(province: string): MacroRegionId {
  const found = KOREA_MACRO_REGIONS.find((g) => g.provinces.includes(province));
  return found?.id || "seoul";
}

export function haversineDistanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Finds the closest measured region among all 75 Korean districts from a user's GPS coordinates */
export function findNearestKoreanRegion(
  lng: number,
  lat: number
): { region: RegionGeoPoint; distanceKm: number } {
  const userCoords: [number, number] = [lng, lat];
  let best: RegionGeoPoint = KOREA_REGION_GEO["seoul-gangnam"];
  let minKm = Infinity;

  for (const geo of Object.values(KOREA_REGION_GEO)) {
    const km = haversineDistanceKm(userCoords, geo.coords);
    if (km < minKm) {
      minKm = km;
      best = geo;
    }
  }
  return { region: best, distanceKm: Number(minKm.toFixed(1)) };
}
