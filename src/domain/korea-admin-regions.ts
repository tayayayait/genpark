import { KOREA_REGION_GEO, haversineDistanceKm } from "./korea-region-coords";

export type ProvinceCode =
  | "seoul"
  | "gyeonggi"
  | "incheon"
  | "busan"
  | "daegu"
  | "daejeon"
  | "gwangju"
  | "ulsan"
  | "sejong"
  | "gangwon"
  | "chungbuk"
  | "chungnam"
  | "jeonbuk"
  | "jeonnam"
  | "gyeongbuk"
  | "gyeongnam"
  | "jeju";

export interface KoreanProvinceMeta {
  code: ProvinceCode;
  name: string; // e.g. "대전광역시"
  shortName: string; // e.g. "대전"
  hasMetroAll: boolean;
  metroGenrankSlug?: string;
}

export interface KoreanAdminDistrict {
  slug: string; // Exact GenRank API v2 region slug (1:1 mapping for all 75 active regions)
  provinceCode: ProvinceCode;
  provinceName: string; // Level 1: 17 광역시·도
  name: string; // Level 2: 시·군·구 (or "OO 전체" for metro-wide option)
  displayName: string; // Clean readable name e.g. "대전 서구" / "구미시" / "서울 중구"
  isProvinceAll?: boolean;
  commercialDistricts?: string[]; // Level 3: 주요 상권 (둔산, 서면, 송도, 상무, 분당, 동탄, 일산...)
  aliases?: string[];
  coords: [number, number]; // [lng, lat]
  genrankSlug: string; // Always backed by an active GenRank measured slug
  metroParentSlug?: string;
}

/** Official 17 Provinces & Metropolitan Cities of South Korea (all 17 have active GenRank regions) */
export const KOREAN_PROVINCES: KoreanProvinceMeta[] = [
  { code: "seoul", name: "서울특별시", shortName: "서울", hasMetroAll: false },
  { code: "gyeonggi", name: "경기도", shortName: "경기", hasMetroAll: false },
  { code: "incheon", name: "인천광역시", shortName: "인천", hasMetroAll: true, metroGenrankSlug: "incheon" },
  { code: "busan", name: "부산광역시", shortName: "부산", hasMetroAll: true, metroGenrankSlug: "busan" },
  { code: "daegu", name: "대구광역시", shortName: "대구", hasMetroAll: true, metroGenrankSlug: "daegu" },
  { code: "daejeon", name: "대전광역시", shortName: "대전", hasMetroAll: true, metroGenrankSlug: "daejeon" },
  { code: "gwangju", name: "광주광역시", shortName: "광주", hasMetroAll: true, metroGenrankSlug: "gwangju" },
  { code: "ulsan", name: "울산광역시", shortName: "울산", hasMetroAll: true, metroGenrankSlug: "ulsan" },
  { code: "sejong", name: "세종특별자치시", shortName: "세종", hasMetroAll: true, metroGenrankSlug: "sejong" },
  { code: "gangwon", name: "강원특별자치도", shortName: "강원", hasMetroAll: false },
  { code: "chungbuk", name: "충청북도", shortName: "충북", hasMetroAll: false },
  { code: "chungnam", name: "충청남도", shortName: "충남", hasMetroAll: false },
  { code: "jeonbuk", name: "전북특별자치도", shortName: "전북", hasMetroAll: false },
  { code: "jeonnam", name: "전라남도", shortName: "전남", hasMetroAll: false },
  { code: "gyeongbuk", name: "경상북도", shortName: "경북", hasMetroAll: false },
  { code: "gyeongnam", name: "경상남도", shortName: "경남", hasMetroAll: false },
  { code: "jeju", name: "제주특별자치도", shortName: "제주", hasMetroAll: true, metroGenrankSlug: "jeju" },
];

const PROV_NAME_MAP = new Map(KOREAN_PROVINCES.map((p) => [p.code, p.name]));
const PROV_SHORT_MAP = new Map(KOREAN_PROVINCES.map((p) => [p.code, p.shortName]));

type CompactDistrictTuple = [
  slug: string,
  name: string,
  lng: number,
  lat: number,
  genrankSlug: string,
  commercialDistricts?: string[],
  aliases?: string[],
];

/** Names that collide across multiple Korean provinces/metros and MUST include a province prefix */
const AMBIGUOUS_BASE_NAMES = new Set([
  "중구",
  "서구",
  "동구",
  "남구",
  "북구",
  "강서구",
]);

function buildProvinceDistricts(
  provinceCode: ProvinceCode,
  rows: CompactDistrictTuple[],
  options?: {
    metroParentSlug?: string;
    includeAllNode?: { coords: [number, number]; commercialDistricts?: string[]; aliases?: string[] };
  }
): KoreanAdminDistrict[] {
  const provinceName = PROV_NAME_MAP.get(provinceCode) || provinceCode;
  const provShort = PROV_SHORT_MAP.get(provinceCode) || provinceCode;
  const list: KoreanAdminDistrict[] = [];

  if (options?.includeAllNode && options.metroParentSlug) {
    list.push({
      slug: options.metroParentSlug,
      provinceCode,
      provinceName,
      name: `${provShort} 전체`,
      displayName: provShort,
      isProvinceAll: true,
      commercialDistricts: options.includeAllNode.commercialDistricts,
      aliases: Array.from(
        new Set([
          provinceName,
          provShort,
          `${provShort} 전체`,
          `${provinceName} 전체`,
          `${provShort}시`,
          ...(options.includeAllNode.aliases || []),
        ])
      ),
      coords: options.includeAllNode.coords,
      genrankSlug: options.metroParentSlug,
    });
  }

  for (const [slug, name, lng, lat, genrankSlug, commercialDistricts, aliases] of rows) {
    const isSeoul = provinceCode === "seoul";
    const isSejong = provinceCode === "sejong";
    const isMetroSub = Boolean(options?.metroParentSlug);
    const shortCity = name.replace(/(시|군)$/, "");
    const needsProvDisambiguation = AMBIGUOUS_BASE_NAMES.has(name);
    const displayName = isSejong
      ? "세종"
      : needsProvDisambiguation
        ? `${provShort} ${name}`
        : isSeoul
          ? name
          : isMetroSub
            ? `${provShort} ${name}`
            : name;

    const baseAliases = [
      name,
      displayName,
      `${provShort} ${name}`,
      `${provinceName} ${name}`,
      ...(shortCity.length >= 2
        ? [shortCity, `${provShort} ${shortCity}`, `${provinceName} ${shortCity}`]
        : []),
      ...(commercialDistricts || []),
      ...(aliases || []),
    ];

    list.push({
      slug,
      provinceCode,
      provinceName,
      name,
      displayName,
      commercialDistricts,
      aliases: Array.from(new Set(baseAliases)),
      coords: [lng, lat],
      genrankSlug,
      metroParentSlug: options?.metroParentSlug,
    });
  }

  return list;
}

/**
 * Complete GenRank API v2 Active Korean Regions Catalog:
 * 17 Provinces/Metros -> Exactly 75 Active GenRank AI-Measured Regions (100% live data coverage)
 */
export const KOREAN_ADMIN_DISTRICTS: KoreanAdminDistrict[] = [
  // 1. 서울특별시 (25개 자치구 전체)
  ...buildProvinceDistricts("seoul", [
    ["seoul-gangnam", "강남구", 127.0473, 37.5172, "seoul-gangnam", ["강남역", "역삼", "선릉", "삼성", "신사·압구정", "청담"]],
    ["seoul-seocho", "서초구", 127.0324, 37.4837, "seoul-seocho", ["교대", "서초", "반포", "양재", "방배"]],
    ["seoul-songpa", "송파구", 127.1059, 37.5145, "seoul-songpa", ["잠실", "석촌", "문정", "가락", "위례"]],
    ["seoul-mapo", "마포구", 126.9018, 37.5663, "seoul-mapo", ["홍대", "합정", "망원", "공덕", "상암"]],
    ["seoul-yongsan", "용산구", 126.9905, 37.5326, "seoul-yongsan", ["용산역", "신용산", "이태원", "한남", "이촌"]],
    ["seoul-jongno", "종로구", 126.9794, 37.573, "seoul-jongno", ["광화문", "종각", "혜화", "익선동"]],
    ["seoul-jung", "중구", 126.9979, 37.5641, "seoul-jung", ["명동", "을지로", "충무로", "시청", "동대문"]],
    ["seoul-seongdong", "성동구", 127.0369, 37.5633, "seoul-seongdong", ["성수", "왕십리", "서울숲", "옥수"]],
    ["seoul-gwangjin", "광진구", 127.0823, 37.5385, "seoul-gwangjin", ["건대입구", "구의", "자양", "군자"]],
    ["seoul-dongdaemun", "동대문구", 127.0398, 37.5744, "seoul-dongdaemun", ["청량리", "회기", "장한평", "이문"]],
    ["seoul-jungnang", "중랑구", 127.0927, 37.6066, "seoul-jungnang", ["상봉", "면목", "망우", "사가정"]],
    ["seoul-seongbuk", "성북구", 127.0167, 37.5891, "seoul-seongbuk", ["성신여대", "안암", "길음", "월곡"]],
    ["seoul-gangbuk", "강북구", 127.0257, 37.6396, "seoul-gangbuk", ["수유", "미아", "미아사거리"]],
    ["seoul-dobong", "도봉구", 127.0471, 37.6688, "seoul-dobong", ["창동", "쌍문", "방학", "도봉산"]],
    ["seoul-nowon", "노원구", 127.0568, 37.6542, "seoul-nowon", ["노원역", "상계", "중계", "공릉"]],
    ["seoul-eunpyeong", "은평구", 126.9291, 37.6027, "seoul-eunpyeong", ["연신내", "불광", "응암", "구파발"]],
    ["seoul-seodaemun", "서대문구", 126.9368, 37.5791, "seoul-seodaemun", ["신촌", "이대", "충정로", "홍제"]],
    ["seoul-yangcheon", "양천구", 126.8664, 37.5169, "seoul-yangcheon", ["목동", "오목교", "신정"]],
    ["seoul-gangseo", "강서구", 126.8495, 37.551, "seoul-gangseo", ["마곡", "발산", "화곡", "까치산", "김포공항"]],
    ["seoul-guro", "구로구", 126.8874, 37.4954, "seoul-guro", ["신도림", "구로디지털단지", "개봉"]],
    ["seoul-geumcheon", "금천구", 126.8955, 37.4569, "seoul-geumcheon", ["가산디지털단지", "독산", "시흥"]],
    ["seoul-yeongdeungpo", "영등포구", 126.8962, 37.5264, "seoul-yeongdeungpo", ["여의도", "영등포역", "당산", "문래"]],
    ["seoul-dongjak", "동작구", 126.9393, 37.5124, "seoul-dongjak", ["사당", "이수", "노량진", "상도", "보라매"]],
    ["seoul-gwanak", "관악구", 126.9516, 37.4784, "seoul-gwanak", ["서울대입구", "신림", "낙성대", "봉천"]],
    ["seoul-gangdong", "강동구", 127.1238, 37.5301, "seoul-gangdong", ["천호", "길동", "강동역", "고덕", "둔촌"]],
  ]),

  // 2. 경기도 (18개 측정 시·구)
  ...buildProvinceDistricts("gyeonggi", [
    ["gg-suwon", "수원시", 127.0286, 37.2636, "gg-suwon", ["영통", "광교", "인계동", "수원역", "팔달", "장안"]],
    ["gg-bundang", "성남시 (분당)", 127.1219, 37.3827, "gg-bundang", ["분당", "판교", "서현", "정자", "야탑", "모란"], ["성남시", "성남", "성남시 분당구", "분당구", "분당"]],
    ["gg-yongin", "용인시", 127.1775, 37.2411, "gg-yongin", ["수지", "죽전", "기흥", "동백", "처인"]],
    ["gg-ilsan", "고양시 (일산)", 126.77, 37.6584, "gg-ilsan", ["일산", "라페스타", "웨스턴돔", "백석", "화정", "삼송"], ["고양시", "고양", "일산(고양)", "일산"]],
    ["gg-dongtan", "화성시 (동탄)", 127.0772, 37.2009, "gg-dongtan", ["동탄", "동탄2신도시", "병점", "향남", "봉담"], ["화성시", "화성", "동탄(화성)", "동탄"]],
    ["gg-bucheon", "부천시", 126.766, 37.5034, "gg-bucheon", ["부천역", "중동", "상동", "신중동", "역곡"]],
    ["gg-ansan", "안산시", 126.8309, 37.3219, "gg-ansan", ["중앙동", "고잔동", "상록수", "한대앞"]],
    ["gg-anyang", "안양시 (동안)", 126.9568, 37.3943, "gg-anyang", ["평촌", "범계", "인덕원", "안양일번가"], ["안양시", "안양", "안양 동안", "안양시 동안구"]],
    ["gg-namyangju", "남양주시", 127.2165, 37.636, "gg-namyangju", ["다산", "별내", "호평·평내", "진접", "덕소"]],
    ["gg-pyeongtaek", "평택시", 127.1129, 36.9921, "gg-pyeongtaek", ["고덕", "소사벌", "평택역", "송탄"]],
    ["gg-siheung", "시흥시", 126.803, 37.38, "gg-siheung", ["배곧", "은계", "정왕", "목감"]],
    ["gg-paju", "파주시", 126.78, 37.7599, "gg-paju", ["운정", "야당", "금촌", "문산"]],
    ["gg-uijeongbu", "의정부시", 127.0338, 37.7381, "gg-uijeongbu", ["의정부역", "민락", "회룡", "금오"]],
    ["gg-gimpo", "김포시", 126.7156, 37.6152, "gg-gimpo", ["구래", "장기", "운양", "사우", "풍무"]],
    ["gg-hanam", "하남시", 127.2148, 37.5393, "gg-hanam", ["미사", "감일", "위례", "스타필드"]],
    ["gg-gwangmyeong", "광명시", 126.8644, 37.4786, "gg-gwangmyeong", ["철산", "광명역", "하안", "소하"]],
    ["gg-gunpo", "군포시", 126.9352, 37.3617, "gg-gunpo", ["산본", "금정", "당정"]],
    ["gg-guri", "구리시", 127.1296, 37.5943, "gg-guri", ["구리역", "갈매", "돌다리", "토평"]],
  ]),

  // 3. 인천광역시 (3곳: 전체 + 부평구 + 연수구/송도)
  ...buildProvinceDistricts(
    "incheon",
    [
      ["incheon-bupyeong", "부평구", 126.7219, 37.5074, "incheon-bupyeong", ["부평역", "부평문화의거리", "산곡", "삼산"]],
      ["incheon-songdo", "연수구 (송도)", 126.647, 37.3826, "incheon-songdo", ["송도", "송도국제도시", "연수동", "동춘동"], ["연수구", "인천 송도", "송도"]],
    ],
    {
      metroParentSlug: "incheon",
      includeAllNode: { coords: [126.7052, 37.4563], commercialDistricts: ["구월동", "부평", "송도", "청라"] },
    }
  ),

  // 4. 부산광역시 (3곳: 전체 + 해운대구 + 부산진구/서면)
  ...buildProvinceDistricts(
    "busan",
    [
      ["busan-haeundae", "해운대구", 129.1636, 35.1631, "busan-haeundae", ["해운대", "센텀시티", "마린시티", "좌동", "장산"]],
      ["busan-seomyeon", "부산진구 (서면)", 129.0596, 35.1578, "busan-seomyeon", ["서면", "전포동", "부전동", "양정"], ["부산진구", "부산 서면", "서면"]],
    ],
    {
      metroParentSlug: "busan",
      includeAllNode: { coords: [129.0756, 35.1796], commercialDistricts: ["서면", "해운대", "남포동", "광안리", "동래"] },
    }
  ),

  // 5. 대구광역시 (2곳: 전체 + 수성구)
  ...buildProvinceDistricts(
    "daegu",
    [
      ["daegu-suseong", "수성구", 128.6306, 35.8582, "daegu-suseong", ["범어동", "수성못", "시지", "만촌동", "황금동"]],
    ],
    {
      metroParentSlug: "daegu",
      includeAllNode: { coords: [128.6014, 35.8714], commercialDistricts: ["동성로", "반월당", "범어동", "동대구역"] },
    }
  ),

  // 6. 대전광역시 (2곳: 전체 + 서구/둔산)
  ...buildProvinceDistricts(
    "daejeon",
    [
      ["daejeon-dunsan", "서구 (둔산)", 127.3786, 36.3519, "daejeon-dunsan", ["둔산동", "탄방동", "갈마동", "관저동", "도안"], ["서구", "대전 서구", "대전 둔산", "둔산동", "둔산"]],
    ],
    {
      metroParentSlug: "daejeon",
      includeAllNode: { coords: [127.3845, 36.3504], commercialDistricts: ["둔산동", "봉명동", "은행동", "관평동"] },
    }
  ),

  // 7. 광주광역시 (2곳: 전체 + 서구/상무)
  ...buildProvinceDistricts(
    "gwangju",
    [
      ["gwangju-sangmu", "서구 (상무)", 126.8515, 35.1525, "gwangju-sangmu", ["상무지구", "치평동", "화정동", "풍암동", "금호동"], ["서구", "광주 서구", "광주 상무", "상무지구"]],
    ],
    {
      metroParentSlug: "gwangju",
      includeAllNode: { coords: [126.8526, 35.1595], commercialDistricts: ["상무지구", "수완지구", "충장로", "봉선동"] },
    }
  ),

  // 8. 울산광역시 (1곳)
  ...buildProvinceDistricts("ulsan", [], {
    metroParentSlug: "ulsan",
    includeAllNode: { coords: [129.3114, 35.5384], commercialDistricts: ["삼산동", "성남동", "달동", "무거동"] },
  }),

  // 9. 세종특별자치시 (1곳)
  ...buildProvinceDistricts("sejong", [
    ["sejong", "세종특별자치시", 127.289, 36.48, "sejong", ["나성동", "도담동", "아름동", "보람동", "새롬동", "조치원"], ["세종시", "세종", "세종 전체"]],
  ]),

  // 10. 강원특별자치도 (3곳)
  ...buildProvinceDistricts("gangwon", [
    ["chuncheon", "춘천시", 127.73, 37.8813, "chuncheon", ["명동", "퇴계동", "석사동", "거두리", "강원대"]],
    ["wonju", "원주시", 127.9202, 37.3422, "wonju", ["무실동", "단계동", "반곡혁신도시", "기업도시", "평원동"]],
    ["gangneung", "강릉시", 128.8761, 37.7519, "gangneung", ["교동택지", "안목해변", "경포", "중앙시장", "포남동"]],
  ]),

  // 11. 충청북도 (1곳)
  ...buildProvinceDistricts("chungbuk", [
    ["cheongju", "청주시", 127.4898, 36.6424, "cheongju", ["복대동", "율량동", "가경동", "산남동", "성안길", "오창", "오송"]],
  ]),

  // 12. 충청남도 (2곳)
  ...buildProvinceDistricts("chungnam", [
    ["cheonan", "천안시", 127.1522, 36.8151, "cheonan", ["불당동", "두정동", "신부동", "쌍용동", "청당동", "백석동"]],
    ["asan", "아산시", 127.0025, 36.7898, "asan", ["배방", "탕정", "온양온천", "모종동", "천안아산역"]],
  ]),

  // 13. 전북특별자치도 (2곳)
  ...buildProvinceDistricts("jeonbuk", [
    ["jeonju", "전주시", 127.148, 35.8242, "jeonju", ["신시가지", "객사·객리단길", "에코시티", "혁신도시", "서신동", "전북대"]],
    ["iksan", "익산시", 126.9576, 35.9483, "iksan", ["영등동", "모현동", "부송동", "원광대", "익산역"]],
  ]),

  // 14. 전라남도 (3곳)
  ...buildProvinceDistricts("jeonnam", [
    ["suncheon", "순천시", 127.4872, 34.9506, "suncheon", ["연향동", "조례동", "신대지구", "오천지구", "순천역"]],
    ["yeosu", "여수시", 127.6622, 34.7604, "yeosu", ["웅천", "학동", "여서동", "이순신광장", "소호동"]],
    ["mokpo", "목포시", 126.3922, 34.8118, "mokpo", ["하당", "평화광장", "남악", "옥암동", "원도심"]],
  ]),

  // 15. 경상북도 (2곳)
  ...buildProvinceDistricts("gyeongbuk", [
    ["pohang", "포항시", 129.3435, 36.019, "pohang", ["영일대", "이동", "효자동", "죽도", "양덕동", "장성동", "오천"]],
    ["gumi", "구미시", 128.3446, 36.1195, "gumi", ["인동", "옥계", "형곡동", "원평동", "송정동", "산동읍", "봉곡동", "상모동"]],
  ]),

  // 16. 경상남도 (4곳)
  ...buildProvinceDistricts("gyeongnam", [
    ["changwon", "창원시", 128.6811, 35.228, "changwon", ["상남동", "중앙동", "합성동", "진해", "마산", "용호동", "중동"]],
    ["gimhae", "김해시", 128.8894, 35.2285, "gimhae", ["내외동", "장유", "율하", "삼계동", "어방동"]],
    ["jinju", "진주시", 128.1076, 35.18, "jinju", ["충무공동(혁신도시)", "평거동", "칠암동", "초전동", "가좌동"]],
    ["yangsan", "양산시", 129.0372, 35.335, "yangsan", ["물금", "증산", "범어", "중부동", "덕계", "웅상"]],
  ]),

  // 17. 제주특별자치도 (1곳)
  ...buildProvinceDistricts("jeju", [], {
    metroParentSlug: "jeju",
    includeAllNode: { coords: [126.5312, 33.4996], commercialDistricts: ["노형동", "연동", "아라동", "중문", "서귀포"], aliases: ["제주시", "서귀포시", "제주도"] },
  }),
];

const DISTRICT_BY_SLUG = new Map(KOREAN_ADMIN_DISTRICTS.map((d) => [d.slug, d]));

export function getAdminDistrictBySlug(slug: string): KoreanAdminDistrict | null {
  return DISTRICT_BY_SLUG.get(slug) || null;
}

export function getDistrictsByProvince(provinceCode: ProvinceCode): KoreanAdminDistrict[] {
  return KOREAN_ADMIN_DISTRICTS.filter((d) => d.provinceCode === provinceCode);
}

/**
 * Normalizes legacy/full Korean administrative province names into canonical short prefixes
 * so queries like "강원도 춘천", "전라북도 전주", "제주도", "세종시" match reliably.
 */
export function normalizeAdminSearchQuery(raw: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/강원특별자치도|강원도/g, "강원"],
    [/전북특별자치도|전라북도/g, "전북"],
    [/제주특별자치도|제주도/g, "제주"],
    [/세종특별자치시|세종시/g, "세종"],
    [/서울특별시|서울시/g, "서울"],
    [/부산광역시|부산시/g, "부산"],
    [/대구광역시|대구시/g, "대구"],
    [/인천광역시|인천시/g, "인천"],
    [/광주광역시/g, "광주"],
    [/대전광역시|대전시/g, "대전"],
    [/울산광역시|울산시/g, "울산"],
    [/경기도/g, "경기"],
    [/충청북도|충북도/g, "충북"],
    [/충청남도|충남도/g, "충남"],
    [/전라남도|전남도/g, "전남"],
    [/경상북도|경북도/g, "경북"],
    [/경상남도|경남도/g, "경남"],
  ];

  let normalized = raw.trim().toLowerCase();
  for (const [pattern, rep] of replacements) {
    normalized = normalized.replace(pattern, rep);
  }
  return normalized.replace(/\s+/g, " ").trim();
}

/** Builds a 100% unambiguous Korean administrative search query for Naver/Kakao Map links */
export function buildFullRegionSearchQuery(
  district: Pick<KoreanAdminDistrict, "provinceCode" | "provinceName" | "name" | "isProvinceAll">,
  industryName: string
): string {
  const cleanName = district.name.replace(/\s*\([^)]*\)\s*/g, "").trim();
  if (district.isProvinceAll || district.provinceCode === "sejong") {
    return `${district.provinceName} ${industryName}`.trim();
  }
  return `${district.provinceName} ${cleanName} ${industryName}`.trim();
}

/** Prevents duplicated province-prefix labels like "대전 대전 전체", "세종 세종특별자치시", "부산 부산진구" */
export function formatDistrictButtonLabel(
  provinceShortName: string,
  districtName: string
): { prefix: string | null; label: string } {
  const cleanShort = provinceShortName.trim();
  const cleanName = districtName.trim();
  if (!cleanShort || cleanName.startsWith(cleanShort)) {
    return { prefix: null, label: cleanName };
  }
  return { prefix: cleanShort, label: cleanName };
}

/**
 * Korean word-boundary matcher so "동구" NEVER false-matches "남동구",
 * and "서구" NEVER false-matches "강서구" or "달서구".
 */
export function matchesKoreanKeywordBoundary(text: string, keyword: string): boolean {
  if (!text || !keyword) return false;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(
    `(?<![가-힣])${escaped}(?=$|[^가-힣]|에서|에|의|과|와|은|는|이|가|을|를|도|로|만|쪽|일대|인근|근처|주변|역|점|본점|지점)`
  );
  return regex.test(text);
}

/** Search across ALL 75 GenRank-supported Korean regions & major commercial hubs */
export function searchAllKoreanAdminDistricts(
  query: string,
  limit = 10,
  allowedSlugs?: Set<string>
): KoreanAdminDistrict[] {
  const rawQ = query.trim().toLowerCase();
  if (!rawQ) return [];
  const normQ = normalizeAdminSearchQuery(rawQ);
  const compactRaw = rawQ.replace(/\s+/g, "");
  const compactNorm = normQ.replace(/\s+/g, "");

  const scored: Array<{ item: KoreanAdminDistrict; score: number }> = [];
  for (const d of KOREAN_ADMIN_DISTRICTS) {
    if (allowedSlugs && !allowedSlugs.has(d.genrankSlug)) continue;

    const provShort = (PROV_SHORT_MAP.get(d.provinceCode) || "").toLowerCase();
    const nameL = d.name.toLowerCase();
    const dispL = d.displayName.toLowerCase();
    const provL = d.provinceName.toLowerCase();
    const shortCity = nameL.replace(/\s*\([^)]*\)/g, "").replace(/(시|군)$/, "").trim();
    const hubs = (d.commercialDistricts || []).map((c) => c.toLowerCase());
    const aliases = (d.aliases || []).map((a) => a.toLowerCase());
    const normAliases = aliases.map((a) => normalizeAdminSearchQuery(a));
    const normCombo = `${provShort} ${nameL}`.trim();
    const normShortCombo = `${provShort} ${shortCity}`.trim();

    let score = 0;
    if (
      dispL === rawQ ||
      dispL === normQ ||
      normCombo === normQ ||
      normShortCombo === normQ ||
      aliases.includes(rawQ) ||
      normAliases.includes(normQ)
    ) {
      score = 105;
    } else if (nameL === rawQ || nameL === normQ) {
      score = 100;
    } else if (hubs.some((h) => h === rawQ || h === normQ)) {
      score = 95;
    } else if (
      dispL.startsWith(normQ) ||
      nameL.startsWith(normQ) ||
      normCombo.startsWith(normQ)
    ) {
      score = 86;
    } else if (hubs.some((h) => h.includes(normQ))) {
      score = 78;
    } else if (
      normAliases.some((a) => {
        const c = a.replace(/\s+/g, "");
        return c === compactNorm || c.includes(compactNorm) || c.includes(compactRaw);
      })
    ) {
      score = 72;
    } else if (
      provL.includes(rawQ) ||
      provShort === normQ ||
      `${provL}${nameL}`.includes(compactRaw) ||
      `${provShort}${nameL}`.includes(compactNorm)
    ) {
      score = 52;
    }

    if (score > 0) {
      if (d.isProvinceAll && (rawQ === provL || normQ === provShort || rawQ.includes("전체"))) {
        score += 8;
      }
      scored.push({ item: d, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}

/** Finds closest GenRank-supported region (among all 75 active regions) from GPS coords */
export function findNearestAdminDistrict(
  lng: number,
  lat: number,
  allowedSlugs?: Set<string>
): { district: KoreanAdminDistrict; distanceKm: number } {
  const userCoords: [number, number] = [lng, lat];
  let best = KOREAN_ADMIN_DISTRICTS[0];
  let minKm = Infinity;

  for (const d of KOREAN_ADMIN_DISTRICTS) {
    if (allowedSlugs && !allowedSlugs.has(d.genrankSlug)) continue;
    const km = haversineDistanceKm(userCoords, d.coords);
    if (km < minKm) {
      minKm = km;
      best = d;
    }
  }
  return { district: best, distanceKm: Number(minKm.toFixed(1)) };
}

/**
 * Resolves a GenRank-supported district for a specific industry:
 * - "direct": published for this exact district & industry
 * - "unpublished_industry": region is in GenRank 75, but this specific industry (e.g. 영어학원) is unpublished there
 */
export function resolveGenRankSourceForAdminDistrict(
  district: KoreanAdminDistrict,
  publishedGenrankSlugs: Set<string>
): {
  mode: "direct" | "unpublished_industry";
  sourceGenrankSlug: string;
  sourceLabel: string;
  distanceKm: number;
} {
  if (publishedGenrankSlugs.has(district.genrankSlug)) {
    return {
      mode: "direct",
      sourceGenrankSlug: district.genrankSlug,
      sourceLabel: district.displayName,
      distanceKm: 0,
    };
  }

  // Fallback suggestion metadata (nearest published region for this industry — shown as optional jump, NOT hijacked)
  let bestSlug = "seoul-gangnam";
  let bestLabel = "강남구";
  let minKm = Infinity;

  for (const slug of publishedGenrankSlugs) {
    const geo = KOREA_REGION_GEO[slug];
    if (!geo) continue;
    const km = haversineDistanceKm(district.coords, geo.coords);
    if (km < minKm) {
      minKm = km;
      bestSlug = slug;
      bestLabel = geo.shortName;
    }
  }

  return {
    mode: "unpublished_industry",
    sourceGenrankSlug: bestSlug,
    sourceLabel: bestLabel,
    distanceKm: Number(minKm.toFixed(1)),
  };
}

const SMART_INDUSTRY_KEYWORDS: Array<{ key: string; patterns: string[] }> = [
  { key: "services-health-dental", patterns: ["치과", "임플란트", "교정치과"] },
  { key: "services-health-dermatology", patterns: ["피부과"] },
  { key: "services-health-oriental", patterns: ["한의원", "한방병원"] },
  { key: "services-health-orthopedics", patterns: ["정형외과", "도수치료"] },
  { key: "services-fitness-gyms", patterns: ["헬스장", "헬스", "피트니스", "휘트니스", "pt"] },
  { key: "services-beauty-hair", patterns: ["미용실", "헤어샵", "헤어", "바버샵"] },
  { key: "places-cafes", patterns: ["카페", "커피", "베이커리"] },
  { key: "services-education-english", patterns: ["영어학원", "어학원", "영어회화"] },
];

/**
 * Smartly routes natural everyday queries from the home search bar:
 * - "구미 미용실", "강남 치과", "둔산 카페", "세종시" -> /map?industry=...&region=...
 * - "토스", "올리브영", "기아 EV3" -> /xray?brand=...
 */
export function resolveSmartSearchDestination(rawQuery: string): string {
  const cleaned = rawQuery.trim();
  const lower = cleaned.toLowerCase();

  let matchedIndustryKey: string | null = null;
  let remaining = cleaned;

  for (const ind of SMART_INDUSTRY_KEYWORDS) {
    for (const kw of ind.patterns) {
      if (lower.includes(kw)) {
        matchedIndustryKey = ind.key;
        remaining = remaining.replace(new RegExp(kw, "gi"), " ").replace(/\s+/g, " ").trim();
        break;
      }
    }
    if (matchedIndustryKey) break;
  }

  if (matchedIndustryKey && remaining.length >= 2) {
    const districtHit = searchAllKoreanAdminDistricts(remaining, 1)[0];
    if (districtHit) {
      return `/map?industry=${encodeURIComponent(matchedIndustryKey)}&region=${encodeURIComponent(districtHit.slug)}`;
    }
  }

  if (!matchedIndustryKey && cleaned.length >= 2 && cleaned.length <= 24) {
    const normLower = normalizeAdminSearchQuery(lower);
    const compactNorm = normLower.replace(/\s+/g, "");

    const exactMatch = KOREAN_ADMIN_DISTRICTS.find((d) => {
      const provShort = (PROV_SHORT_MAP.get(d.provinceCode) || "").toLowerCase();
      const n = d.name.toLowerCase();
      const disp = d.displayName.toLowerCase();
      const provL = d.provinceName.toLowerCase();
      const short = n.replace(/\s*\([^)]*\)/g, "").replace(/(시|군|구)$/, "").trim();
      const aliases = (d.aliases || []).map((a) => normalizeAdminSearchQuery(a));

      if (d.isProvinceAll && (lower === provL || normLower === provShort || normLower === `${provShort} 전체`)) {
        return true;
      }
      return (
        n === lower ||
        n === normLower ||
        disp === lower ||
        disp === normLower ||
        aliases.includes(normLower) ||
        aliases.some((a) => a.replace(/\s+/g, "") === compactNorm) ||
        (short.length >= 2 && short === normLower) ||
        (d.commercialDistricts || []).some((c) => c.toLowerCase() === normLower)
      );
    });
    if (exactMatch) {
      return `/map?industry=services-health-dental&region=${encodeURIComponent(exactMatch.slug)}`;
    }
  }

  return `/xray?brand=${encodeURIComponent(cleaned)}`;
}
