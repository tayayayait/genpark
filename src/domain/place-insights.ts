import type {
  AiEngineId,
  AiFinalVerdict,
  BrandDecisionInsights,
  CitationChannel,
  EngineRankMetric,
  GradeTier,
  PlaceRecommendationReason,
  RecommendedPlace,
} from "./types";
import { AI_ENGINE_META } from "./types";
import { cleanMarkdownForDisplay, formatDomainDisplay, withJosa } from "@/lib/utils";

/** Common Korean nouns ending in 동/면/리/읍/역 that are NOT place names */
const NON_PLACE_SUFFIX_WORDS = new Set([
  "운동", "활동", "변동", "행동", "감동", "이동", "작동", "자동", "공동", "노동", "아동",
  "진동", "연동", "충동", "가동", "기동", "부동", "수동", "능동", "혼동", "동동", "전동",
  "합동", "협동", "단동", "출동", "시동", "구동", "방동", "발동", "유동", "마동", "강동",
  "정면", "측면", "후면", "전면", "이면", "표면", "내면", "외면", "단면", "화면", "수면",
  "라면", "냉면", "국면", "방면", "당면", "직면", "대면", "비면", "휴면", "안면", "구강악안면",
  "관리", "정리", "처리", "수리", "분리", "원리", "논리", "심리", "물리", "생리", "지리",
  "거리", "자리", "무리", "우리", "미리", "유리", "편리", "합리", "금리", "권리", "복리",
  "치료", "진료", "완료", "마무리", "카테고리", "디렉토리", "패밀리", "갤러리", "베이커리",
  "수입", "구입", "도입", "가입", "영업", "작업", "창업", "졸업", "직업", "산업", "수업",
  "지역", "영역", "내역", "구역", "전역", "번역", "경력", "이력", "역할", "역량", "근역",
  "지하역", "주변역",
]);

/** Rejects Korean conditional/verb endings accidentally matching `면` (찾는다면, 싶다면, 알려주시면, 있으면...) */
export function isFalsePositivePlaceWord(word: string): boolean {
  const w = word.trim();
  if (w.length < 2) return true;
  if (NON_PLACE_SUFFIX_WORDS.has(w)) return true;
  if (/(?:다면|라면|으면|하면|되면|보면|오면|가면|시면|려면|면서|내면|안면|수면|표면|측면|후면|정면|화면|국면|이면)$/.test(w)) {
    return true;
  }
  return false;
}

/** Rejects Korean adverbs/particles ending in `로` (전용으로, 기준으로, 중심으로, 무료로...) so they never match as road names */
export function isFalsePositiveRoadWord(roadPhrase: string): boolean {
  const head = roadPhrase.trim().split(/\s+/)[0] || "";
  if (/^(?:따로|서로|바로|주로)$/.test(head)) return true;
  return /(?:으로|위주로|별도로|실제로|추가로|앞으로|진료로|치료로|관리로|무료로|유료로|이유로|방식으로|기준으로|전용으로|중심으로|대상으로|목적으로|만족도로)$/.test(
    head
  );
}

/** Shared practical consumer tags across ALL local industries */
const SHARED_PLACE_TAG_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: "무료 주차", pattern: /무료\s*주차|전용\s*주차|주차\s*가능|주차\s*지원|주차장|평지\s*주차|넓은\s*주차/ },
  { tag: "역세권", pattern: /출구|도보\s*\d+분|역\s*인근|역\s*근처|역\s*주변|역\s*앞|아이파크몰/ },
  { tag: "가격 합리적", pattern: /가격\s*합리|합리적|할인\s*혜택|가성비|투명한\s*가격|투명한\s*비용|부담\s*없|부담\s*적|정찰제|1만원|15,000원|18,000원/ },
  { tag: "친절·꼼꼼함", pattern: /친절|섬세한|꼼꼼|만족도|평점\s*[45]\.|별점\s*[45]\.|후기.{0,12}좋|세심/ },
  { tag: "네이버 예약", pattern: /네이버\s*예약|간편결제|지역화폐|제로페이|우선\s*예약|예약제/ },
];

/** Industry-tailored practical condition tag rules across all 8 nationwide local categories */
const INDUSTRY_TAG_RULES: Record<string, Array<{ tag: string; pattern: RegExp }>> = {
  "services-health-dental": [
    { tag: "야간 진료", pattern: /야간\s*진료|야간\s*운영|밤\s*8시|밤\s*9시|20시|21시|오후\s*8시|오후\s*9시|저녁\s*8시|저녁\s*9시|평일\s*저녁|직장인\s*야간/ },
    { tag: "주말·일요일", pattern: /주말\s*진료|일요일\s*진료|365일|연중무휴|토·일|토요일과\s*일요일|공휴일|주말\s*운영/ },
    { tag: "전문의 협진", pattern: /전문의|협진|분과별|서울대\s*출신|보존과|보철과|치주과|구강악안면외과/ },
    { tag: "과잉진료 없음", pattern: /과잉\s*진료\s*없|과잉으로\s*치료하지|양심적|정직한\s*진료|필요한\s*치료만|자연치아\s*보존|자연치아\s*살리기/ },
    { tag: "임플란트 특화", pattern: /임플란트|뼈이식|자체\s*기공소|사후관리/ },
    { tag: "치아 교정", pattern: /교정\s*특화|교정\s*전문|교정\s*상담|치과교정과|교정전문의|투명교정/ },
    { tag: "수면·무통 치료", pattern: /수면\s*치료|수면\s*치과|수면\s*마취|수면\s*임플란트|의식하진정|진정\s*치료|공포증|무통|통증\s*최소화/ },
    { tag: "최신 장비(CT)", pattern: /콘빔CT|3D\s*CT|미세현미경|0\.1mm|정밀\s*진단|디지털\s*네비게이션/ },
    { tag: "병원급·대형", pattern: /병원급|대규모|대형\s*치과|상급종합|대학병원|놀이방/ },
  ],
  "services-health-dermatology": [
    { tag: "피부과 전문의", pattern: /피부과\s*전문의|전문의\s*1|전문의가\s*상주|전문의\s*진료|전문의\s*상담/ },
    { tag: "리프팅·레이저", pattern: /리프팅|레이저|울쎄라|써마지|안티에이징|탄력|토닝/ },
    { tag: "여드름·색소·흉터", pattern: /여드름|색소|기미|흉터|모공|잡티|아토피|알레르기|두드러기|건선|피부질환/ },
    { tag: "1인실·프라이빗", pattern: /1인실|프라이빗|1:1\s*맞춤|꼼꼼한\s*1:1/ },
    { tag: "야간·주말 진료", pattern: /야간|저녁|20시|21시|주말|토요일|일요일|공휴일/ },
    { tag: "과잉진료 없음", pattern: /과잉\s*진료\s*없|양심적|정직한|꼭\s*필요한/ },
    { tag: "대학병원·협진", pattern: /대학병원|협진|대형\s*피부과|피부과\s*의원/ },
  ],
  "services-health-oriental": [
    { tag: "추나요법·체형교정", pattern: /추나|체형\s*교정|척추|골반|도수|거북목/ },
    { tag: "통증·교통사고", pattern: /교통사고|입원실|디스크|관절|통증|침\s*치료|약침|봉침/ },
    { tag: "한약·다이어트", pattern: /한약|보약|다이어트|공진단|체질|맞춤\s*처방|여성\s*질환|산후/ },
    { tag: "야간 진료", pattern: /야간|저녁|20시|21시|퇴근/ },
    { tag: "주말·일요일", pattern: /주말|일요일|365일|연중무휴|공휴일|토·일/ },
    { tag: "한방병원·대형", pattern: /한방병원|대형|협진|입원/ },
  ],
  "services-health-orthopedics": [
    { tag: "도수·재활치료", pattern: /도수\s*치료|재활|물리\s*치료|운동\s*치료|체외충격파/ },
    { tag: "척추·관절 특화", pattern: /척추|관절|허리|디스크|무릎|어깨|목\s*통증|스포츠\s*손상/ },
    { tag: "비수술 치료", pattern: /비수술|신경차단술|주사\s*치료|보존적|과잉\s*진료\s*없/ },
    { tag: "전문의 협진", pattern: /정형외과\s*전문의|전문의|협진|대학병원/ },
    { tag: "최신 장비(MRI·CT)", pattern: /MRI|CT|초음파|X-ray|정밀\s*검사/ },
    { tag: "야간·주말 진료", pattern: /야간|저녁|20시|21시|주말|토요일|일요일|365일/ },
  ],
  "services-fitness-gyms": [
    { tag: "24시간 운영", pattern: /24시간|연중무휴|새벽|자정|오전\s*5시|오전\s*6시|교대\s*근무/ },
    { tag: "PT·맞춤 코칭", pattern: /PT|1:1|트레이너|코칭|체형|자세|바디\s*체인지|식단/ },
    { tag: "GX·필라테스", pattern: /GX|필라테스|요가|스피닝|그룹\s*PT|줌바/ },
    { tag: "명품 머신·대형", pattern: /명품\s*머신|GYM80|해머|테크노짐|넓은|대규모|\d{3}평|다양한.{0,8}머신|웨이트/ },
    { tag: "사우나·샤워시설", pattern: /사우나|스파|샤워|피로|부대\s*공간|쾌적/ },
    { tag: "영업 압박 없음", pattern: /영업\s*압박이\s*적|부담\s*없|스스로\s*운동|초보자/ },
  ],
  "services-beauty-hair": [
    { tag: "펌·레이어드", pattern: /펌|레이어드|빌드펌|히피펌|볼륨매직|매직|스타일링|웨이브/ },
    { tag: "염색·퍼스널컬러", pattern: /염색|뿌리염색|탈색|퍼스널\s*컬러|애쉬|컬러/ },
    { tag: "남성 커트·다운펌", pattern: /남성\s*커트|남자\s*다운펌|다운펌|바버|이용원|맨즈/ },
    { tag: "1인샵·프라이빗", pattern: /1인샵|1:1|프라이빗|조용한|집중해서\s*시술/ },
    { tag: "두피·모발 클리닉", pattern: /두피|스케일링|탈모|클리닉|손상모|복구|헤어스파|오주아|시세이도/ },
    { tag: "커트 맛집", pattern: /커트|잘\s*잘라|단발|얼굴형|맞춤\s*헤어/ },
  ],
  "places-cafes": [
    { tag: "대형·정원·뷰", pattern: /대형|넓은|잔디\s*정원|분수|야외|루프탑|뷰|풍경|공장|통창/ },
    { tag: "디저트·베이커리", pattern: /디저트|베이커리|케이크|크레이프|에그타르트|티라미수|빵|브런치|소금빵|휘낭시에/ },
    { tag: "데이트·감성", pattern: /데이트|세련된|인테리어|유럽|감성|포토|예쁜|아기자기|독특한\s*분위기/ },
    { tag: "스페셜티·커피", pattern: /스페셜티|로스팅|원두|드립|라떼|에스프레소|커피\s*조합|커피\s*맛/ },
    { tag: "아늑·작업 공간", pattern: /아늑|조용|좌석|카공|작업|대화|넓찍/ },
  ],
  "services-education-english": [
    { tag: "성인 회화·스피킹", pattern: /성인|회화|스피킹|프리토킹|소그룹\s*회화|비즈니스\s*영어/ },
    { tag: "토익·오픽·시험", pattern: /토익|토플|아이엘츠|오픽|토스|시험|점수|수능|내신/ },
    { tag: "소수정예·1:1", pattern: /소수\s*정예|소그룹|1:1|밀착\s*케어|맞춤|5~7명/ },
    { tag: "원어민 수업", pattern: /원어민|네이티브|영어\s*소통|스피킹\s*환경/ },
    { tag: "초등·유아 영어", pattern: /유아|초등|아이|4세|놀이터|체험형|파닉스/ },
    { tag: "저녁·주말반", pattern: /저녁|야간|주말|직장인|출장|온라인/ },
  ],
};

/** Friendly engine names for plain-Korean AI synthesis prose */
const VERDICT_ENGINE_NAME: Record<AiEngineId, string> = {
  chatgpt: "ChatGPT",
  naver: "네이버 AI 브리핑",
  claude: "Claude",
  gemini: "Gemini",
  google_aio: "구글 AI 요약",
  naver_tab: "네이버 AI 탭",
};

function describeSourceDomainKorean(domain: string, channel?: CitationChannel): string {
  const d = formatDomainDisplay(domain).toLowerCase();
  if (d.includes("blog.naver.com")) return "네이버 블로그 실사용 후기";
  if (d.includes("youtube.com")) return "유튜브 리뷰 영상";
  if (d.includes("glowpick.com")) return "화장품 전문 리뷰(glowpick.com)";
  if (d.includes("apps.apple.com") || d.includes("play.google.com")) return "앱스토어 이용자 평점";
  if (d.includes("musinsa.com")) return "패션 커머스(musinsa.com)";
  if (d.includes("reborncar.co.kr") || d.includes("getcha.kr") || d.includes("motoya.co.kr")) {
    return `자동차 전문 정보(${d})`;
  }
  if (d.includes("reddit.com") || d.includes("cafe.naver.com") || d.includes("clien.net")) {
    return `커뮤니티 실후기(${d})`;
  }
  if (d.includes("hankyung") || d.includes("joongang") || d.includes("mk.co.kr") || d.includes("chosun")) {
    return `언론 비교 기사(${d})`;
  }
  if (channel === "official") return `공식 홈페이지(${d})`;
  if (channel === "media") return `언론 기사(${d})`;
  if (channel === "commerce") return `전문 커머스(${d})`;
  if (channel === "community") return `커뮤니티(${d})`;
  return d;
}

/**
 * Trims Korean/mixed prose cleanly at a full sentence boundary (never mid-syllable like "있습니").
 */
export function trimToCompleteSentence(raw: string, maxLen: number): string {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= maxLen) {
    return /[.!?…]$/.test(text) ? text : /[다요죠]$/.test(text) ? `${text}.` : text;
  }

  // Prefer the last complete sentence boundary within [minKeep, maxLen]
  const minKeep = Math.min(14, Math.floor(maxLen * 0.25));
  const slice = text.slice(0, maxLen);

  // Match sentence endings: ".", "!", "?" (not inside decimals/domains like 4.5 or blog.naver.com)
  let bestEnd = -1;
  for (let i = slice.length - 1; i >= minKeep; i--) {
    const ch = slice[i];
    if (ch === "!" || ch === "?") {
      bestEnd = i + 1;
      break;
    }
    if (ch === ".") {
      const prev = slice[i - 1] || "";
      const next = text[i + 1] || "";
      const isDecimalOrDomain = /[0-9a-zA-Z]/.test(prev) && /[0-9a-zA-Z]/.test(next);
      if (!isDecimalOrDomain) {
        bestEnd = i + 1;
        break;
      }
    }
  }
  if (bestEnd >= minKeep) {
    return slice.slice(0, bestEnd).trim();
  }

  // If the first sentence itself exceeds maxLen, keep it whole if it ends shortly after maxLen
  const extendedLimit = Math.min(text.length, maxLen + 55);
  for (let i = maxLen; i < extendedLimit; i++) {
    const ch = text[i];
    if (ch === "!" || ch === "?") {
      return text.slice(0, i + 1).trim();
    }
    if (ch === ".") {
      const prev = text[i - 1] || "";
      const next = text[i + 1] || "";
      const isDecimalOrDomain = /[0-9a-zA-Z]/.test(prev) && /[0-9a-zA-Z]/.test(next);
      if (!isDecimalOrDomain) {
        return text.slice(0, i + 1).trim();
      }
    }
  }

  // Last resort: cut cleanly on a whitespace/clause boundary (never mid-word)
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= minKeep ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,·/:\-–—]+$/, "").trim()}…`;
}

/** Converts a `bestFor` phrase into a natural Korean predicate without duplicating "추천" */
function formatBestForPredicate(bestFor: string, tagText: string): string {
  const cleaned = bestFor.replace(/\.$/, "").trim();
  if (/분께\s*추천$/.test(cleaned)) {
    return `${tagText}${cleaned.replace(/\s*추천$/, " 특히 잘 맞습니다.")}`;
  }
  if (/때\s*추천$/.test(cleaned)) {
    return `${tagText}${cleaned.replace(/\s*추천$/, " 특히 잘 맞습니다.")}`;
  }
  return `${tagText}${cleaned}입니다.`;
}

/** Synthesizes a concise, natural-Korean final verdict combining all AI evaluations for a local place */
function buildPlaceAiVerdict(params: {
  name: string;
  regionShortName: string;
  industryName: string;
  consensusRank: number;
  aiCount: number;
  recommendedBy: RecommendedPlace["recommendedBy"];
  highlightTags: string[];
  bestFor: string;
  reasons: PlaceRecommendationReason[];
  dataTier: "weekly_live" | "recent_4w";
  total4wMentions: number;
}): string {
  const {
    name,
    regionShortName,
    industryName,
    consensusRank,
    aiCount,
    recommendedBy,
    highlightTags,
    bestFor,
    reasons,
    dataTier,
    total4wMentions,
  } = params;

  const engineLabels = recommendedBy
    .slice(0, 3)
    .map((r) => VERDICT_ENGINE_NAME[r.engine])
    .join("·");
  const realTags = highlightTags.filter(
    (t) => !t.includes("공통 추천") && !t.includes("최근 4주") && !t.includes(regionShortName)
  );
  const tagText = realTags.length > 0 ? `${realTags.slice(0, 3).join("·")} 강점을 바탕으로 ` : "";

  if (dataTier === "recent_4w") {
    return `최근 4주간 ${engineLabels}에서 총 ${total4wMentions}회 반복 추천된 ${regionShortName} 검증 ${industryName}입니다. ${formatBestForPredicate(bestFor, tagText)}`;
  }

  const rawLead = reasons[0]?.quote || reasons[0]?.summary || "";
  let cleanedLead = "";
  if (
    rawLead &&
    !rawLead.includes("추천 목록에서") &&
    !rawLead.includes("위로 선정된 곳입니다")
  ) {
    const stripped = rawLead
      .replace(/^[•·\-*]\s*/, "")
      // Strip trailing bare domain citations like "(daangn.com)"
      .replace(/\s*\([a-z0-9.-]+\.[a-z]{2,}\)\s*$/i, "")
      // Strip redundant "동네 — 업소명:" or "업소명:" header prefix
      .replace(/^[^:：]{2,42}[:：]\s*/, (prefix) => {
        const compactPrefix = prefix.replace(/\s+/g, "").toLowerCase();
        const compactName = name.replace(/\s+/g, "").toLowerCase();
        return compactPrefix.includes(compactName) || prefix.includes("—") ? "" : prefix;
      })
      .replace(/…$/, "")
      .trim();
    if (stripped.length >= 12) {
      const trimmedLead = trimToCompleteSentence(stripped, 140);
      cleanedLead = /[.!?…]$/.test(trimmedLead)
        ? ` ${trimmedLead}`
        : ` 주요 특징으로 ${trimmedLead} 등이 꼽힙니다.`;
    }
  }

  const opener =
    aiCount >= 2
      ? `${engineLabels} 등 ${aiCount}개 AI가 공통 추천한 ${regionShortName} ${industryName} ${consensusRank}위입니다.`
      : `${withJosa(engineLabels, "이/가")} ${recommendedBy[0]?.rank || consensusRank}위로 꼽은 ${regionShortName} ${industryName}입니다.`;

  return `${opener} ${formatBestForPredicate(bestFor, tagText)}${cleanedLead}`.trim();
}
/** Practical strength tag rules for national brands on /xray */
const BRAND_TAG_RULES: Array<{ tag: string; pattern: RegExp }> = [
  { tag: "통합 자산·소비 자동연동", pattern: /자산|계좌·카드|자동\s*연동|마이데이터|한곳에서\s*보|소비\s*내역|핀테크/ },
  { tag: "직관적 UX·쇼핑 편의", pattern: /직관적|간편|편리|초보자|쉬운|UI|사용자\s*경험|쇼핑\s*앱|디지털\s*뱅킹/ },
  { tag: "가성비·가격 경쟁력", pattern: /가성비|가격\s*대비|합리적|무료|저렴|할인|2만원\s*이하|수수료\s*저렴/ },
  { tag: "금리·혜택·모임통장", pattern: /금리|혜택|포인트|적립|캐시백|수수료\s*면제|모임통장|신용대출|만보기/ },
  { tag: "높은 인지도·신뢰도", pattern: /가장\s*많이|1위|대표|대중적|가입자|신뢰|안정적|사랑하는|20~30대|고객만족도/ },
  { tag: "업무 효율·생산성", pattern: /메모|노트|위키|업무\s*효율|생산성|협업|프리랜서|일감/ },
  { tag: "디자인·품질·실사용 후기", pattern: /품질|퀄리티|디자인|소재|내구성|완성도|베이직|일상복|선크림|glowpick|뷰티/ },
  { tag: "친환경·도심형 실용성", pattern: /전기차|소형\s*전기차|도심용|주행거리|보조금/ },
];

function buildNameVariants(name: string, regionShortName?: string): string[] {
  const trimmed = name.trim();
  const variants = new Set<string>([trimmed]);

  // Match "강남구청점" <-> "강남구청역점" interchangeably
  if (/[가-힣]점$/.test(trimmed) && !/[가-힣]역점$/.test(trimmed)) {
    variants.add(trimmed.replace(/점$/, "역점"));
  } else if (/[가-힣]역점$/.test(trimmed)) {
    variants.add(trimmed.replace(/역점$/, "점"));
  }

  const noBranch = trimmed
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+(강남점|서울본점|서울강남|강남역점|강남|본점|분당점|해운대점|구미점|구미|대전|제주|원주|광주)$/g, "")
    .trim();
  if (noBranch.length >= 2) variants.add(noBranch);

  const regionTokens = [
    regionShortName,
    "강남역",
    "강남",
    "분당",
    "해운대",
    "수성구",
    "수성",
    "대전",
    "제주",
    "구미",
    "원주",
    "광주",
    "용산",
  ].filter((x): x is string => Boolean(x && x.length >= 2));

  for (const base of [trimmed, noBranch]) {
    const shortStem = base
      .replace(/(치과교정과치과의원|치과의원|치과병원|피부과의원|성형외과의원|의원|병원)$/g, (m) =>
        m.startsWith("치과") ? "치과" : m.startsWith("피부과") ? "피부과" : ""
      )
      .trim();
    if (shortStem.length >= 2) variants.add(shortStem);

    for (const rt of regionTokens) {
      if (base.startsWith(rt)) {
        const stripped = base.slice(rt.length).trim();
        if (stripped.length >= 3) variants.add(stripped);
      }
      if (shortStem.startsWith(rt)) {
        const stripped = shortStem.slice(rt.length).trim();
        if (stripped.length >= 3) variants.add(stripped);
      }
    }
  }

  return Array.from(variants).sort((a, b) => b.length - a.length);
}

function lineMatchesAnyVariant(line: string, variants: string[]): boolean {
  const lower = line.toLowerCase();
  const compact = lower.replace(/\s+/g, "");
  return variants.some((v) => {
    const vl = v.toLowerCase();
    const vc = vl.replace(/\s+/g, "");
    return vc.length >= 2 && (lower.includes(vl) || compact.includes(vc));
  });
}

/**
 * Checks whether a bullet line is ABOUT this entity (subject/title), not merely mentioning it in another place's body.
 * Prevents cross-contamination (e.g., 스테이550 accidentally stealing 하스커피's street address).
 */
function bulletIsAboutEntity(rawBulletLine: string, variants: string[]): boolean {
  const stripped = rawBulletLine.trim().replace(/^[-*•]\s+/, "");

  // 1. Check bold subject span at start: **EntityName** or **Purpose — EntityName**
  const boldHeader = stripped.match(/^\*\*([^*]+)\*\*/);
  if (boldHeader?.[1]) {
    return lineMatchesAnyVariant(boldHeader[1], variants);
  }

  // 2. Check segment before first colon `:` (e.g. `하스커피: ...` or `55탑플란트치과의원(주소): ...`)
  const colonIdx = stripped.search(/[:：]/);
  if (colonIdx > 0 && colonIdx <= 48) {
    return lineMatchesAnyVariant(stripped.slice(0, colonIdx), variants);
  }

  // 3. Check short headline bullets (e.g. `- 구미미르치과병원`) or leading 36 chars
  if (stripped.length <= 44) {
    return lineMatchesAnyVariant(stripped, variants);
  }
  return lineMatchesAnyVariant(stripped.slice(0, 36), variants);
}

/** Strips redundant AI section prefixes like "• 특징:", "추천 이유.", "이용 팁." */
export function cleanReasonLead(raw: string): string {
  let cleaned = raw.replace(/\[강조 표시 시작\]|\[강조 표시 끝\]/g, "").trim();
  // Strip repeated leading bullet markers & section labels (e.g. "• 특징: ..." -> "...")
  for (let pass = 0; pass < 3; pass++) {
    const next = cleaned
      .replace(/^[•·\-*]\s*/, "")
      .replace(/^(?:추천\s*이유|주요\s*특징|특징|추천|장점|요약|이용\s*팁|위치)\s*[:：.—-]\s*/i, "")
      .trim();
    if (next === cleaned) break;
    cleaned = next;
  }
  return cleaned.replace(/\s{2,}/g, " ").trim();
}

/**
 * If a line lists TWO OR MORE distinct businesses separated by `/` outside parentheses
 * (e.g. `아이엠피부과의원 (서구 탄방동) / 더리턴피부과의원 (유성구 원신흥동)`),
 * isolate ONLY the segment belonging to this entity so it never steals a neighboring business's address or dong.
 * Never splits slashes inside parentheses like `(단계동 / 일요일 진료)` or single-entity bullets like `주소 / 전화번호`.
 */
function isolateSlashSegment(line: string, variants: string[]): string {
  if (!line.includes("/")) return line;
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let idx = 0; idx < line.length; idx++) {
    const ch = line[idx];
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    else if (ch === "/" && depth === 0) {
      parts.push(line.slice(start, idx).trim());
      start = idx + 1;
    }
  }
  parts.push(line.slice(start).trim());
  if (parts.length < 2) return line;

  const bizPattern =
    /(?:치과|피부과|의원|병원|한의원|카페|커피|베이커리|헤어|살롱|미용|짐|휘트니스|피트니스|학원|어학원|스튜디오)/;
  const bizPartsCount = parts.filter((p) => bizPattern.test(p)).length;
  if (bizPartsCount < 2) return line;

  const matched = parts.filter((part) => lineMatchesAnyVariant(part, variants));
  if (matched.length > 0 && matched.length < parts.length) {
    return matched.join(" / ");
  }
  return line;
}

/**
 * Extracts BOTH a clean user-facing reason summary AND the entity's OWN context block
 * (preserving parent bullet parentheses, continuation address lines, phone numbers, and table location columns)
 * WITHOUT stealing addresses or phones from neighboring businesses.
 */
export function extractEntityContextFromText(
  rawText: string,
  entityName: string,
  regionShortName?: string
): { reason: string | null; fullContext: string } {
  if (!rawText || !entityName) return { reason: null, fullContext: "" };
  const variants = buildNameVariants(entityName, regionShortName);
  const lines = rawText.split(/\r?\n/);

  const contextChunks: string[] = [];
  let bestReason: string | null = null;

  // 1. Check Markdown tables (standard `| a | b |` AND non-leading-pipe `a | b | c | d`)
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.includes("|") || /^\|?[\s-:|]+\|?$/.test(trimmed)) continue;
    const cells = trimmed
      .split("|")
      .map((c) => cleanMarkdownForDisplay(c).trim())
      .filter(Boolean);
    if (cells.length >= 2 && cells.some((c) => c.length <= 36 && lineMatchesAnyVariant(c, variants))) {
      contextChunks.push(cells.join(" | "));
      const nameIdx = cells.findIndex((c) => c.length <= 36 && lineMatchesAnyVariant(c, variants));
      const rest = cells.filter((_, idx) => idx !== nameIdx).join(" · ");
      if (!bestReason && rest.length >= 6) {
        bestReason = cleanReasonLead(rest);
      }
    }
  }

  // 2. Check heading block (### / #### PlaceName followed by description lines)
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^#{2,4}\s+/.test(trimmed) && lineMatchesAnyVariant(trimmed, variants)) {
      const headingClean = cleanMarkdownForDisplay(trimmed);
      const bodyParts: string[] = [];
      for (let j = i + 1; j < Math.min(lines.length, i + 8); j++) {
        const next = lines[j].trim();
        if (/^#{2,4}\s+/.test(next) || next === "---") break;
        if (!next) continue;
        if (/^[-*]\s*\[[^\]]+\]\(https?:\/\/[^)]+\)\s*$/.test(next)) continue;
        bodyParts.push(cleanMarkdownForDisplay(next));
      }
      const joined = bodyParts.join(" ").trim();
      contextChunks.push(`${headingClean} ${joined}`.trim());
      if (!bestReason && joined.length >= 12) {
        bestReason = trimToCompleteSentence(cleanReasonLead(joined), 220);
      }
    }
  }

  // 3. Check bullet point ABOUT this entity (parent + indented continuation lines + sub-bullets!)
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (/^[-*•]\s+/.test(trimmed)) {
      const cleanedRawBullet = cleanMarkdownForDisplay(trimmed).replace(/^•\s*/, "");
      const isDirectSubject = bulletIsAboutEntity(rawLine, variants);
      // Handle slash-separated multi-entity bullets (e.g. "• 아이엠피부과의원 (서구 탄방동) / 더리턴피부과의원 (유성구 원신흥동)")
      if (!isDirectSubject && trimmed.includes("/") && lineMatchesAnyVariant(cleanedRawBullet, variants)) {
        const isolated = isolateSlashSegment(cleanedRawBullet, variants);
        if (isolated !== cleanedRawBullet) {
          contextChunks.push(isolated);
          if (!bestReason && isolated.length >= 10) {
            bestReason = trimToCompleteSentence(cleanReasonLead(isolated), 220);
          }
          continue;
        }
      }
      if (!isDirectSubject) continue;

      const cleanedFirst = isolateSlashSegment(cleanedRawBullet, variants);
      const subParts: string[] = [];

      for (let j = i + 1; j < Math.min(lines.length, i + 8); j++) {
        const sub = lines[j];
        const subTrimmed = sub.trim();
        if (!subTrimmed) {
          const peek = lines[j + 1];
          if (peek && /^\s{2,}/.test(peek)) continue;
          break;
        }
        if (/^#{1,6}\s+/.test(subTrimmed) || subTrimmed === "---") break;
        if (/^[-*•]\s+/.test(sub)) break;
        if (/^\s{2,}/.test(sub)) {
          const cleanSub = cleanMarkdownForDisplay(subTrimmed).replace(/^•\s*/, "");
          if (cleanSub) subParts.push(cleanSub);
        } else {
          break;
        }
      }

      const combinedBlock = [cleanedFirst, ...subParts].join(" ").trim();
      contextChunks.push(combinedBlock);

      if (!bestReason) {
        if (subParts.length > 0) {
          const joinedSub = subParts.map(cleanReasonLead).join(" ");
          if (joinedSub.length >= 12) {
            bestReason = trimToCompleteSentence(joinedSub, 220);
          }
        }
        if (!bestReason) {
          const withoutLeadingName = cleanedFirst
            .replace(/^[^:：—-]{0,38}[:：—-]\s*/, (m) =>
              lineMatchesAnyVariant(m, variants) ? "" : m
            )
            .trim();
          const candidate = cleanReasonLead(
            withoutLeadingName.length >= 14 ? withoutLeadingName : cleanedFirst
          );
          if (candidate.length >= 12) bestReason = trimToCompleteSentence(candidate, 220);
        }
      }
    }
  }

  // 4. Fallback: best sentence mentioning the entity (reason only; only add to context if no own block found)
  if (!bestReason) {
    const cleanAll = cleanMarkdownForDisplay(rawText);
    const sentences = cleanAll
      .split(/(?<=[.!?다요])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 14 && lineMatchesAnyVariant(s, variants));

    if (sentences.length > 0) {
      const rich =
        sentences.find((s) =>
          /강점|추천|진료|전문의|특화|편리|친절|주차|야간|주말|가격|연동|가성비|협진|보존|예약|위치/.test(
            s
          )
        ) || sentences[0];
      bestReason = trimToCompleteSentence(cleanReasonLead(rich), 210);
      if (contextChunks.length === 0) {
        contextChunks.push(isolateSlashSegment(rich, variants));
      }
    }
  }

  return {
    reason: bestReason,
    fullContext: contextChunks.join(" | "),
  };
}

export function extractEntityReasonFromText(
  rawText: string,
  entityName: string,
  regionShortName?: string
): string | null {
  return extractEntityContextFromText(rawText, entityName, regionShortName).reason;
}

export function extractPlaceHighlightTags(
  combinedText: string,
  maxTags = 4,
  industryKey = "services-health-dental"
): string[] {
  const tags: string[] = [];
  const rules = [
    ...(INDUSTRY_TAG_RULES[industryKey] || INDUSTRY_TAG_RULES["services-health-dental"]),
    ...SHARED_PLACE_TAG_RULES,
  ];
  for (const rule of rules) {
    if (rule.pattern.test(combinedText) && !tags.includes(rule.tag)) {
      tags.push(rule.tag);
      if (tags.length >= maxTags) break;
    }
  }
  return tags;
}

export function extractPhoneNumber(text: string): string | null {
  if (!text) return null;
  const m = text.match(/\b(0\d{1,2}-\d{3,4}-\d{4}|1[568]\d{2}-\d{4})\b/);
  return m?.[1] || null;
}

/**
 * Universally extracts clean Korean road addresses, subway stations, or 행정동/읍/면/리 across ALL 75 regions,
 * filtering out Korean verb endings (`~다면`, `~라면`, `~시면`, `구강악안면`) and particles (`전용으로`, `기준으로`).
 */
export function extractLocationHint(combinedText: string): string | null {
  if (!combinedText) return null;

  // 1. Road address with `길` (e.g. "테헤란로2길 27", "옥계신당로5안길 14-5", "금오산로16길 15", "서초대로77길 15")
  const gilRegex =
    /((?:[가-힣]{2,6}(?:시|구|군)\s+)?[가-힣]{2,10}\d{0,2}(?:대로|로)\s*\d*(?:번|안)?길\s+\d+(?:-\d+)?)(?![\d-]|길|번길|안길|층|호|명|개|원|만|천|백|년|월|일|시|분|초|곳|회|점|위|평|세|건)/g;
  let m: RegExpExecArray | null;
  while ((m = gilRegex.exec(combinedText)) !== null) {
    const candidate = m[1].trim();
    if (!isFalsePositiveRoadWord(candidate)) return candidate;
  }

  // 2. Road address with `대로/로` + SPACE + building number (supports "신당1로 30", "논현로 406에", "역전로 6-1에"; NEVER backtracks mid-number!)
  const mainRegex =
    /((?:[가-힣]{2,6}(?:시|구|군)\s+)?[가-힣]{2,10}\d{0,2}(?:대로|로)\s+\d+(?:-\d+)?)(?![\d-]|길|번길|안길|가(?![가-힣])|층|호|명|개|원|만|천|백|년|월|일|시|분|초|곳|회|점|위|평|세|건)/g;
  while ((m = mainRegex.exec(combinedText)) !== null) {
    const candidate = m[1].trim();
    if (!isFalsePositiveRoadWord(candidate)) return candidate;
  }

  // 3. Subway station + exit / walking minutes
  const stationExit = combinedText.match(
    /([가-힣]{2,7}역(?:\s*\d+번\s*출구)?(?:\s*(?:에서|인근|근처|주변|도보\s*약?\s*\d+분)){1,2})/
  );
  if (stationExit?.[1]) {
    const baseStation = stationExit[1].match(/([가-힣]{2,7}역)/)?.[1] || "";
    if (!isFalsePositivePlaceWord(baseStation)) return stationExit[1].trim();
  }

  // 4. Eup/Myeon + optional Ri (looping over all matches to skip verbs like ~다면/~라면/~시면/구강악안면!)
  const eupParen = combinedText.match(/([가-힣]{2,4}(?:읍|면))\s*\(([가-힣]{2,4})\)/);
  if (eupParen?.[1] && !isFalsePositivePlaceWord(eupParen[1])) {
    return `${eupParen[1]} ${eupParen[2]}리`;
  }
  const eupRegex =
    /(?:^|[\s(·,|/])([가-힣]{2,4}(?:읍|면)(?:\s+[가-힣]{2,4}리)?)(?=$|[\s)·,|/에서쪽의과와는은이가을를도로만])/g;
  while ((m = eupRegex.exec(combinedText)) !== null) {
    const candidate = m[1].trim();
    const head = candidate.split(/\s+/)[0];
    if (!isFalsePositivePlaceWord(head)) {
      return candidate;
    }
  }

  // 5. Universal Korean 행정동 / 법정동 / 가 (e.g. "형곡동", "상모동", "한강로2가", "인동", "옥계동", "둔산동과")
  const gaMatch = combinedText.match(
    /(?:^|[\s(·,|/])([가-힣]{2,6}\d가)(?=$|[\s)·,|/에서쪽의과와는은이가을를도로만])/
  );
  if (gaMatch?.[1]) return gaMatch[1].trim();

  const dongRegex =
    /(?:^|[\s(·,|/])([가-힣]{1,5}\d?동)(?=$|[\s)·,|/에서쪽의과와는은이가을를도로만])/g;
  while ((m = dongRegex.exec(combinedText)) !== null) {
    const candidate = m[1].trim();
    if (!isFalsePositivePlaceWord(candidate)) {
      return candidate;
    }
  }

  // 6. Bare subway station name
  const stRegex = /(?:^|[\s(·,|/])([가-힣]{2,7}역)(?=$|[\s)·,|/에서인근근처주변점쪽])/g;
  while ((m = stRegex.exec(combinedText)) !== null) {
    const candidate = m[1].trim();
    if (!isFalsePositivePlaceWord(candidate)) {
      return `${candidate} 인근`;
    }
  }

  return null;
}

function buildBestForSummary(
  tags: string[],
  industryName: string,
  aiCount: number,
  industryKey = "services-health-dental"
): string {
  // Beauty / Hair
  if (industryKey === "services-beauty-hair") {
    if (tags.includes("1인샵·프라이빗")) return "조용한 1:1 프라이빗 맞춤 시술을 원하는 분께 추천";
    if (tags.includes("남성 커트·다운펌")) return "남성 커트·다운펌을 깔끔하고 합리적으로 받고 싶은 분께 추천";
    if (tags.includes("두피·모발 클리닉")) return "손상모 복구·두피 스케일링 등 클리닉 케어가 필요한 분께 추천";
    if (tags.includes("염색·퍼스널컬러")) return "퍼스널 컬러·톤 맞춤 염색 스타일을 찾는 분께 추천";
    if (tags.includes("펌·레이어드")) return "레이어드컷·빌드펌 등 트렌디한 펌 스타일을 원하는 분께 추천";
  }

  // Cafes
  if (industryKey === "places-cafes") {
    if (tags.includes("대형·정원·뷰")) return "탁 트인 대형 공간·정원 뷰에서 여유롭게 쉬고 싶은 분께 추천";
    if (tags.includes("디저트·베이커리")) return "시그니처 디저트·베이커리와 커피를 함께 즐기고 싶은 분께 추천";
    if (tags.includes("데이트·감성")) return "세련된 인테리어와 감성적인 데이트 코스를 찾는 분께 추천";
    if (tags.includes("스페셜티·커피")) return "원두·로스팅 등 커피 자체의 맛을 중시하는 분께 추천";
    if (tags.includes("아늑·작업 공간")) return "아늑한 분위기에서 대화하거나 여유롭게 머물고 싶을 때 추천";
  }

  // Gyms
  if (industryKey === "services-fitness-gyms") {
    if (tags.includes("24시간 운영") && tags.includes("사우나·샤워시설")) {
      return "시간 제약 없이 24시간 운동하고 사우나·스파로 피로를 풀고 싶은 분께 추천";
    }
    if (tags.includes("24시간 운영")) return "출근 전 새벽·퇴근 후 심야 등 자유롭게 운동하려는 분께 추천";
    if (tags.includes("PT·맞춤 코칭")) return "1:1 자세 교정·식단·체형 맞춤 PT를 찾는 분께 추천";
    if (tags.includes("GX·필라테스")) return "헬스뿐 아니라 필라테스·요가·GX 수업을 함께 즐기고 싶을 때 추천";
    if (tags.includes("명품 머신·대형")) return "넓은 공간과 다양한 웨이트 머신 라인업을 중시하는 분께 추천";
  }

  // English Academies
  if (industryKey === "services-education-english") {
    if (tags.includes("토익·오픽·시험")) return "토익·오픽·토스 등 단기 시험 점수 달성이 목표인 분께 추천";
    if (tags.includes("성인 회화·스피킹")) return "실전 성인 영어 회화·스피킹 감각을 키우고 싶은 분께 추천";
    if (tags.includes("초등·유아 영어")) return "유아·초등학생의 즐거운 영어 노출과 기초 습득을 원할 때 추천";
    if (tags.includes("소수정예·1:1")) return "소수정예·밀착 피드백으로 말하기 기회를 늘리고 싶은 분께 추천";
  }

  // Dermatology
  if (industryKey === "services-health-dermatology") {
    if (tags.includes("피부과 전문의") && tags.includes("1인실·프라이빗")) {
      return "피부과 전문의의 프라이빗한 1:1 맞춤 진단·시술을 원할 때 추천";
    }
    if (tags.includes("피부과 전문의")) return "피부과 전문의의 정확한 피부질환 진단과 안전한 시술을 원할 때 추천";
    if (tags.includes("리프팅·레이저")) return "리프팅·레이저·안티에이징 시술 경험이 풍부한 곳을 찾을 때 추천";
    if (tags.includes("여드름·색소·흉터")) return "여드름·색소·흉터 등 피부 고민별 맞춤 치료가 필요할 때 추천";
  }

  // Oriental Medicine / Orthopedics
  if (industryKey === "services-health-oriental") {
    if (tags.includes("추나요법·체형교정")) return "추나요법·체형 교정으로 척추·관절 균형을 잡고 싶은 분께 추천";
    if (tags.includes("통증·교통사고")) return "교통사고 후유증·만성 통증 집중 치료가 필요한 분께 추천";
    if (tags.includes("한약·다이어트")) return "체질별 맞춤 한약·보약·다이어트 처방을 원하는 분께 추천";
  }
  if (industryKey === "services-health-orthopedics") {
    if (tags.includes("도수·재활치료")) return "체계적인 도수치료·재활 운동으로 통증을 개선하고 싶을 때 추천";
    if (tags.includes("척추·관절 특화")) return "허리·목·무릎 등 척추·관절 전문 진단을 원하는 분께 추천";
    if (tags.includes("비수술 치료")) return "수술 부담 없이 비수술·보존적 통증 치료를 우선 고려할 때 추천";
  }

  // Dental & shared practical rules
  if (tags.includes("야간 진료") && tags.includes("주말·일요일")) {
    return "직장인 야간·주말 방문이 편리한 곳을 찾는 분께 추천";
  }
  if (tags.includes("과잉진료 없음") && tags.includes("전문의 협진")) {
    return "과잉진료 없이 분야별 전문의의 꼼꼼한 진단을 원할 때 추천";
  }
  if (tags.includes("과잉진료 없음")) {
    return "과잉진료 걱정 없이 꼭 필요한 치료만 받고 싶은 분께 추천";
  }
  if (tags.includes("임플란트 특화") && tags.includes("수면·무통 치료")) {
    return "임플란트·고난도 시술이나 수면(무통) 치료가 필요한 분께 추천";
  }
  if (tags.includes("임플란트 특화")) {
    return "임플란트·보철 중심의 체계적인 진료를 찾는 분께 추천";
  }
  if (tags.includes("치아 교정")) {
    return "치아 교정 전문 상담과 맞춤 치료를 원하시는 분께 추천";
  }
  if (tags.includes("야간 진료") || tags.includes("야간·주말 진료")) {
    return "퇴근 후 평일 저녁·주말 방문이 편리한 곳을 찾는 분께 추천";
  }
  if (tags.includes("가격 합리적") || tags.includes("친절·꼼꼼함")) {
    return "합리적 비용과 친절·꼼꼼한 후기를 중시하는 분께 추천";
  }
  if (tags.includes("무료 주차")) {
    return "자차 방문 시 편리한 주차 환경을 중시하는 분께 추천";
  }
  if (tags.includes("네이버 예약")) {
    return "네이버 예약·간편결제로 빠르고 편리하게 방문하고 싶을 때 추천";
  }
  if (aiCount >= 2) {
    return `${aiCount}개 AI가 공통으로 꼽은 검증된 ${industryName} 후보`;
  }
  return `실제 방문 목적과 후기 평가를 고려해 추천된 지역 ${industryName}`;
}

function findExternalLinksForPlace(
  placeName: string,
  regionShortName: string,
  citations: Array<{ url?: string; domain?: string; title?: string }>
): {
  naverMapUrl: string;
  kakaoMapUrl: string;
  officialUrl: string | null;
  matchedCitationTitles: string[];
} {
  const variants = buildNameVariants(placeName, regionShortName);
  const query = encodeURIComponent(`${regionShortName} ${placeName}`);
  let naverMapUrl = `https://map.naver.com/p/search/${query}`;
  const kakaoMapUrl = `https://map.kakao.com/?q=${query}`;
  let officialUrl: string | null = null;
  const matchedCitationTitles: string[] = [];

  for (const c of citations) {
    const url = String(c.url || "");
    const title = String(c.title || "");
    const domain = String(c.domain || "").toLowerCase();
    if (!url) continue;

    if (lineMatchesAnyVariant(title, variants)) {
      matchedCitationTitles.push(title);
    }

    if (domain.includes("map.naver.com") && lineMatchesAnyVariant(title, variants)) {
      naverMapUrl = url;
      continue;
    }
    if (
      domain.includes("m.place.naver.com") &&
      naverMapUrl.includes("/p/search/") &&
      lineMatchesAnyVariant(title, variants)
    ) {
      naverMapUrl = url;
      continue;
    }

    const isAggregator =
      domain.includes("naver.com") ||
      domain.includes("daum.net") ||
      domain.includes("kakao.com") ||
      domain.includes("youtube.com") ||
      domain.includes("my-doctor.io") ||
      domain.includes("modoodoc.com") ||
      domain.includes("baram.live") ||
      domain.includes("genrank.com") ||
      domain.includes("dentstat.com") ||
      domain.includes("xn--");

    if (!isAggregator && !officialUrl) {
      if (lineMatchesAnyVariant(title, variants) || lineMatchesAnyVariant(url, variants)) {
        officialUrl = url;
      }
    }
  }

  return { naverMapUrl, kakaoMapUrl, officialUrl, matchedCitationTitles };
}

export function buildRecommendedPlaces(params: {
  qResult: any | null;
  regionShortName: string;
  industryKey?: string;
  industryName: string;
  districtCenter: [number, number];
  normalizeEngineId: (modelId: string) => AiEngineId | null;
  computeWilsonCI: (mentions: number, trials: number) => { rate: number };
}): RecommendedPlace[] {
  const {
    qResult,
    regionShortName,
    industryKey = "services-health-dental",
    industryName,
    districtCenter,
    normalizeEngineId,
    computeWilsonCI,
  } = params;

  if (!qResult?.responses?.length) return [];

  const cellLookup = new Map<string, { trials: number; mentions: number; meanRank: number | null }>();
  const cellsByEntityId = new Map<
    string,
    Array<{ engine: AiEngineId; trials: number; mentions: number; meanRank: number | null }>
  >();

  for (const c of qResult.cells_4w?.cells || []) {
    const eng = normalizeEngineId(c.model_id || "");
    if (!eng) continue;
    const trials = Number(c.trials);
    if (!Number.isFinite(trials) || trials <= 0) continue;
    const mentions = Number(c.mentions || 0);
    const meanRank = typeof c.mean_rank === "number" ? c.mean_rank : null;
    cellLookup.set(`${eng}:${c.entity_id}`, { trials, mentions, meanRank });

    if (mentions > 0) {
      const arr = cellsByEntityId.get(String(c.entity_id)) || [];
      arr.push({ engine: eng, trials, mentions, meanRank });
      cellsByEntityId.set(String(c.entity_id), arr);
    }
  }

  const allCitations: Array<{ url?: string; domain?: string; title?: string }> = [];
  const placeAgg = new Map<
    string,
    {
      id: string;
      slug: string;
      name: string;
      dataTier: "weekly_live" | "recent_4w";
      weightedScore: number;
      total4wMentions: number;
      recommendedBy: RecommendedPlace["recommendedBy"];
      reasons: PlaceRecommendationReason[];
      rawContexts: string[];
    }
  >();
  const seenEntityIds = new Set<string>();
  const seenCompactNames = new Map<string, string>();

  const normalizeCompactPlaceName = (rawName: string) =>
    rawName.replace(/\s+/g, "").toLowerCase();

  // 1. Ingest ALL entities from every AI model's weekly response (NO .slice(0, 6) cap!)
  for (const resp of qResult.responses as any[]) {
    const eng = normalizeEngineId(resp.model_id || "");
    if (!eng) continue;
    const weight = AI_ENGINE_META[eng]?.weight || 0.15;
    const responseText = String(resp.response_text || "");
    if (Array.isArray(resp.citations)) {
      allCitations.push(...resp.citations);
    }

    for (const ent of resp.entities || []) {
      const name = String(ent.name || "").trim();
      if (!name) continue;
      const compactName = normalizeCompactPlaceName(name);
      const existingKey = seenCompactNames.get(compactName);
      const key = existingKey || String(ent.slug || ent.id || name).toLowerCase();
      seenCompactNames.set(compactName, key);
      if (ent.id) seenEntityIds.add(String(ent.id));

      const rank = Number(ent.rank || 1);
      const stat = cellLookup.get(`${eng}:${ent.id}`);
      const mentionRate = stat
        ? computeWilsonCI(stat.mentions, stat.trials).rate
        : null;

      const entry = placeAgg.get(key) || {
        id: String(ent.id || key),
        slug: String(ent.slug || name),
        name,
        dataTier: "weekly_live" as const,
        weightedScore: 0,
        total4wMentions: 0,
        recommendedBy: [],
        reasons: [],
        rawContexts: [],
      };

      entry.weightedScore += weight * (16 - Math.min(rank, 15)) * 10;
      entry.total4wMentions += stat?.mentions || 1;

      if (!entry.recommendedBy.some((r) => r.engine === eng)) {
        entry.recommendedBy.push({ engine: eng, rank, mentionRate });
      }

      const { reason, fullContext } = extractEntityContextFromText(
        responseText,
        name,
        regionShortName
      );
      if (fullContext) {
        entry.rawContexts.push(fullContext);
      }
      if (reason && !entry.reasons.some((r) => r.engine === eng)) {
        entry.reasons.push({
          engine: eng,
          rank,
          summary: trimToCompleteSentence(reason, 150),
          quote: reason,
        });
      }

      placeAgg.set(key, entry);
    }
  }

  // 2. Expand with verified 4-week recurring entities from qResult.entities + cells_4w (ZERO extra API calls!)
  for (const ent of (qResult.entities || []) as any[]) {
    const entId = String(ent.id || "");
    const name = String(ent.name || "").trim();
    if (!entId || !name) continue;
    const compactName = normalizeCompactPlaceName(name);
    if (seenEntityIds.has(entId) || seenCompactNames.has(compactName)) continue;

    const cells = cellsByEntityId.get(entId);
    if (!cells || cells.length === 0) continue;

    const totalMentions = cells.reduce((s, c) => s + c.mentions, 0);
    if (totalMentions <= 0) continue;

    const key = String(ent.slug || entId).toLowerCase();
    seenEntityIds.add(entId);
    seenCompactNames.set(compactName, key);

    const recommendedBy = cells
      .map((c) => ({
        engine: c.engine,
        rank: Math.max(1, Math.round(c.meanRank || 5)),
        mentionRate: computeWilsonCI(c.mentions, c.trials).rate,
      }))
      .sort((a, b) => a.rank - b.rank || b.mentionRate - a.mentionRate);

    const weightedScore = cells.reduce((sum, c) => {
      const w = AI_ENGINE_META[c.engine]?.weight || 0.12;
      const rScore = 12 - Math.min(c.meanRank || 8, 11);
      return sum + w * rScore * (1 + c.mentions * 0.6);
    }, 0);

    // Check if any weekly response text still mentions this 4w entity for extra context
    const rawContexts: string[] = [];
    for (const resp of qResult.responses as any[]) {
      const txt = String(resp.response_text || "");
      if (txt.includes(name)) {
        const ctx = extractEntityContextFromText(txt, name, regionShortName);
        if (ctx.fullContext) rawContexts.push(ctx.fullContext);
      }
    }

    const topEnginesLabel = recommendedBy
      .slice(0, 3)
      .map((r) => AI_ENGINE_META[r.engine].label)
      .join(" · ");
    const bestMeanRank = cells
      .map((c) => c.meanRank)
      .filter((v): v is number => typeof v === "number")
      .sort((a, b) => a - b)[0];

    const summaryText = `최근 4주간 ${topEnginesLabel}에서 총 ${totalMentions}회 반복 추천된 ${regionShortName} ${industryName}${
      bestMeanRank ? ` (최고 평균 ${bestMeanRank.toFixed(1)}위)` : ""
    }입니다.`;

    placeAgg.set(key, {
      id: entId,
      slug: String(ent.slug || name),
      name,
      dataTier: "recent_4w",
      weightedScore,
      total4wMentions: totalMentions,
      recommendedBy,
      reasons: [
        {
          engine: recommendedBy[0].engine,
          rank: recommendedBy[0].rank,
          summary: summaryText,
          quote: summaryText,
        },
      ],
      rawContexts,
    });
  }

  // Sort: weekly_live with concrete answers first, then recent_4w recurring places — up to 60 places!
  const sorted = Array.from(placeAgg.values())
    .sort((a, b) => {
      if (a.dataTier !== b.dataTier) {
        return a.dataTier === "weekly_live" ? -1 : 1;
      }
      if (b.recommendedBy.length !== a.recommendedBy.length) {
        return b.recommendedBy.length - a.recommendedBy.length;
      }
      if (b.weightedScore !== a.weightedScore) {
        return b.weightedScore - a.weightedScore;
      }
      return b.total4wMentions - a.total4wMentions;
    })
    .slice(0, 60);

  return sorted.map((item, idx) => {
    const links = findExternalLinksForPlace(item.name, regionShortName, allCitations);
    const fullContextCombined = [
      item.name,
      ...item.rawContexts,
      ...links.matchedCitationTitles,
    ]
      .filter(Boolean)
      .join(" | ");

    const highlightTags = extractPlaceHighlightTags(fullContextCombined, 4, industryKey);
    const locationHint = extractLocationHint(fullContextCombined);
    const phone = extractPhoneNumber(item.rawContexts.join(" | "));

    const reasons: PlaceRecommendationReason[] =
      item.reasons.length > 0
        ? item.reasons.sort((a, b) => a.rank - b.rank)
        : item.recommendedBy.slice(0, 2).map((r) => ({
            engine: r.engine,
            rank: r.rank,
            summary: `${AI_ENGINE_META[r.engine].label}에서 ${regionShortName} ${industryName} 추천 ${r.rank}위로 선정된 곳입니다.`,
            quote: `${regionShortName} ${industryName} 추천 목록에서 ${r.rank}위로 언급되었습니다.`,
          }));

    const finalHighlightTags =
      highlightTags.length > 0
        ? highlightTags
        : item.dataTier === "recent_4w"
          ? [`최근 4주 ${item.total4wMentions}회 추천`, `${regionShortName} ${industryName}`]
          : item.recommendedBy.length >= 2
            ? [`${item.recommendedBy.length}개 AI 공통 추천`, `${regionShortName} 추천`]
            : [`${regionShortName} ${industryName}`];

    const bestForText =
      item.dataTier === "recent_4w" && highlightTags.length === 0
        ? `최근 4주간 ${item.recommendedBy.length}개 AI가 반복 추천한 ${regionShortName} ${industryName}`
        : buildBestForSummary(highlightTags, industryName, item.recommendedBy.length, industryKey);

    const sortedRecs = item.recommendedBy.sort((a, b) => a.rank - b.rank);

    return {
      id: item.id,
      slug: item.slug,
      name: item.name,
      consensusRank: idx + 1,
      aiCount: item.recommendedBy.length,
      recommendedBy: sortedRecs,
      highlightTags: finalHighlightTags,
      bestFor: bestForText,
      aiVerdict: buildPlaceAiVerdict({
        name: item.name,
        regionShortName,
        industryName,
        consensusRank: idx + 1,
        aiCount: item.recommendedBy.length,
        recommendedBy: sortedRecs,
        highlightTags: finalHighlightTags,
        bestFor: bestForText,
        reasons,
        dataTier: item.dataTier,
        total4wMentions: item.total4wMentions,
      }),
      reasons,
      locationHint,
      roadAddress: null,
      phone,
      coords: districtCenter,
      coordAccuracy: "unlocated",
      dataTier: item.dataTier,
      rawLocationContext: fullContextCombined.slice(0, 900),
      externalLinks: {
        naverMapUrl: links.naverMapUrl,
        kakaoMapUrl: links.kakaoMapUrl,
        officialUrl: links.officialUrl,
      },
    };
  });
}

export function buildBrandDecisionInsights(params: {
  brand: string;
  categoryName: string;
  engines: EngineRankMetric[];
  coMentions: Array<{ slug: string; name: string; count: number }>;
  nationalRank?: number | null;
  grade?: GradeTier;
  avgMentionRate?: number;
  consensusScore?: number;
  favoringEngine?: AiEngineId | null;
  weakestEngine?: AiEngineId | null;
  topQuestions?: Array<{ text: string; mentions: number; trials: number; meanRank: number | null }>;
  topSources?: Array<{ domain: string; count: number; channel: CitationChannel }>;
}): BrandDecisionInsights {
  const {
    brand,
    categoryName,
    engines,
    coMentions,
    nationalRank = null,
    grade = "B",
    avgMentionRate = 0,
    consensusScore = 50,
    favoringEngine = null,
    weakestEngine = null,
    topQuestions = [],
    topSources = [],
  } = params;

  const engineReasons: BrandDecisionInsights["engineReasons"] = [];
  const allRealText: string[] = [];

  for (const eng of engines) {
    if (!eng.available) continue;
    const isSynthetic = eng.answerText.startsWith("[요약 데이터]");
    if (isSynthetic) continue;
    allRealText.push(eng.answerText);
    const extracted = extractEntityReasonFromText(eng.answerText, brand);
    if (extracted) {
      engineReasons.push({
        engine: eng.engine,
        rank: eng.rank,
        summary: extracted,
      });
    }
  }

  // Combine real AI answers + real top winning questions + specialist domains so tags are ALWAYS concrete!
  const questionText = topQuestions.map((q) => q.text).join(" ");
  const sourceDomainText = topSources.map((s) => s.domain).join(" ");
  const combined = `${allRealText.join(" ")} ${questionText} ${sourceDomainText}`;

  const strengthTags: string[] = [];
  for (const rule of BRAND_TAG_RULES) {
    if (rule.pattern.test(combined)) {
      strengthTags.push(rule.tag);
      if (strengthTags.length >= 4) break;
    }
  }
  if (strengthTags.length === 0) {
    strengthTags.push(`${categoryName} 상위 추천`, "멀티 AI 검증 완료");
  }

  // Identify strongest real user questions (ranked best first)
  const bestQuestions = [...topQuestions]
    .filter((q) => q.text && q.text.length >= 5)
    .sort((a, b) => (a.meanRank ?? 99) - (b.meanRank ?? 99))
    .slice(0, 3);

  // Deduplicate Korean descriptions of top cited sources
  const readableSources = Array.from(
    new Set(
      topSources
        .filter((s) => s.domain && s.domain !== "genrank.com")
        .slice(0, 5)
        .map((s) => describeSourceDomainKorean(s.domain, s.channel))
    )
  ).slice(0, 3);

  const activeEngines = engines.filter((e) => e.available && e.trials > 0);
  const topEnginesSorted = [...activeEngines].sort((a, b) => b.mentionRate - a.mentionRate);
  const bestEng = favoringEngine
    ? activeEngines.find((e) => e.engine === favoringEngine) || topEnginesSorted[0]
    : topEnginesSorted[0];
  const weakEng = weakestEngine
    ? activeEngines.find((e) => e.engine === weakestEngine) ||
      topEnginesSorted[topEnginesSorted.length - 1]
    : topEnginesSorted[topEnginesSorted.length - 1];

  const rankPhrase = nationalRank
    ? `${categoryName} 분야 ${nationalRank}위(${grade}등급)`
    : `${categoryName} 주요 추천 브랜드(${grade}등급)`;
  const rankWithAvgPhrase = nationalRank
    ? `${categoryName} 분야 ${nationalRank}위(${grade}등급 · 6개 AI 평균 ${avgMentionRate}%)`
    : `${categoryName} 주요 추천 브랜드(${grade}등급 · 6개 AI 평균 ${avgMentionRate}%)`;

  // Build concrete, non-generic 3-bullet "Why AI Recommends It" synthesis!
  const whyRecommended: string[] = [];

  // Reason 1: Actual AI answer quotes (if present) OR concrete winning user questions
  if (engineReasons.length >= 2) {
    const r1 = engineReasons[0];
    const r2 = engineReasons[1];
    const q1 = trimToCompleteSentence(r1.summary, 92);
    const q2 = trimToCompleteSentence(r2.summary, 92);
    whyRecommended.push(
      `실제 AI 핵심 평가: ${withJosa(VERDICT_ENGINE_NAME[r1.engine], "은/는")} “${q1}”라고 평가했고, ${withJosa(VERDICT_ENGINE_NAME[r2.engine], "은/는")} “${q2}”라고 추천 이유를 정리했습니다.`
    );
  } else if (engineReasons.length === 1) {
    const q1 = trimToCompleteSentence(engineReasons[0].summary, 110);
    whyRecommended.push(
      `실제 AI 답변 근거: ${withJosa(VERDICT_ENGINE_NAME[engineReasons[0].engine], "은/는")} “${q1}”라고 평가하며 추천 목록 상단에 올렸습니다.`
    );
  }

  if (bestQuestions.length > 0) {
    const qList = bestQuestions
      .slice(0, 3)
      .map((q) =>
        q.meanRank && q.meanRank <= 10
          ? `‘${q.text}’(평균 ${q.meanRank.toFixed(1)}위)`
          : `‘${q.text}’`
      )
      .join(", ");
    whyRecommended.push(
      `강한 추천 질문 영역: 실제 이용자들이 ${qList} 같은 질문을 할 때 반복적으로 상위 추천되는 실전 강점이 뚜렷합니다.`
    );
  }

  // Reason 2/3: Trusted evidence sources that drive AI confidence
  if (readableSources.length > 0) {
    whyRecommended.push(
      `신뢰 기반 출처: AI들이 ${readableSources.join(" · ")} 등 총 ${topSources.length}개 출처의 실사용자 후기와 전문 정보를 근거로 추천을 결정했습니다.`
    );
  }

  // Reason 3: Cross-AI evaluation consensus summary
  if (bestEng) {
    const secondEng = topEnginesSorted[1];
    const engHighlight =
      secondEng && secondEng.mentionRate >= 25
        ? `특히 ${VERDICT_ENGINE_NAME[bestEng.engine]}(${bestEng.mentionRate}%)와 ${VERDICT_ENGINE_NAME[secondEng.engine]}(${secondEng.mentionRate}%)에서 높은 추천 빈도를 보였습니다.`
        : `특히 ${VERDICT_ENGINE_NAME[bestEng.engine]}(${bestEng.mentionRate}%)에서 가장 높은 신뢰도를 얻었습니다.`;
    whyRecommended.push(
      `멀티 AI 검증 결과: ${activeEngines.length}개 AI 평균 추천률 ${avgMentionRate}%로 ${rankPhrase}이며, ${engHighlight}`
    );
  }

  // One-line executive AI verdict
  const cleanStrengthPhrase = strengthTags.slice(0, 2).join(" · ");
  const oneLineVerdict =
    engineReasons[0]?.summary && engineReasons[0].summary.length >= 24
      ? `${withJosa(brand, "은/는")} ${rankWithAvgPhrase}로, ${cleanStrengthPhrase} 측면에서 높은 평가를 받습니다. ${trimToCompleteSentence(engineReasons[0].summary, 130)}`
      : bestQuestions.length > 0
        ? `${withJosa(brand, "은/는")} ${rankWithAvgPhrase}로, ‘${bestQuestions[0].text}’ 등 핵심 탐색 질문에서 ${cleanStrengthPhrase} 강점을 인정받아 6개 AI가 꾸준히 추천하는 대표 선택지입니다.`
        : `${withJosa(brand, "은/는")} ${rankWithAvgPhrase}로, ${cleanStrengthPhrase} 강점을 바탕으로 6개 AI가 공통 추천하는 브랜드입니다.`;

  // Practical "Recommended For" guidance tailored to the brand's actual questions & strengths
  const recommendedFor =
    bestQuestions.length >= 2
      ? `‘${bestQuestions[0].text.replace(/\?$/, "")}’ 또는 ‘${bestQuestions[1].text.replace(/\?$/, "")}’ 기준으로 실패 없는 대표 선택지를 찾고, ${cleanStrengthPhrase} 요소를 중시하는 분께 가장 잘 맞습니다.`
      : `${categoryName} 분야에서 ${cleanStrengthPhrase} 강점과 검증된 실사용자 후기를 우선으로 고려하는 분께 추천합니다.`;

  // Balanced, objective "Watch Out / Consider" guidance
  const rivalNames = coMentions
    .slice(0, 3)
    .map((c) => c.name)
    .join(" · ");
  const hasEngineGap =
    bestEng && weakEng && bestEng.engine !== weakEng.engine && bestEng.mentionRate - weakEng.mentionRate >= 20;

  const watchOut = rivalNames
    ? hasEngineGap && weakEng
      ? `목적과 예산에 따라 함께 자주 비교되는 ${rivalNames} 쪽이 더 유리할 수 있으며, ${VERDICT_ENGINE_NAME[weakEng.engine]}(${weakEng.mentionRate}%) 기준 추천률은 상대적으로 낮아 아래 경쟁 브랜드 분석도 함께 살펴본 뒤 결정하는 것을 권장합니다.`
      : `세부 가격·혜택 조건에 따라 함께 자주 거론되는 ${rivalNames}도 경쟁력이 높으므로, 아래 경쟁 브랜드의 AI 추천 분석을 함께 확인해 본인에게 필요한 조건을 대조해 보시는 것이 좋습니다.`
    : hasEngineGap && weakEng
      ? `AI 서비스별로 평가 편차(의견 일치도 ${consensusScore}/100)가 있어 ${VERDICT_ENGINE_NAME[weakEng.engine]}에서는 상대적으로 덜 언급됩니다. 실제 조건과 최신 후기를 함께 확인해 보세요.`
      : `6개 AI 의견 일치도 ${consensusScore}/100으로 안정적인 편이나, 최신 프로모션·가격 조건은 공식 사이트에서 최종 확인하시는 것이 좋습니다.`;

  const confidenceLabel =
    consensusScore >= 70
      ? `${activeEngines.length}개 AI 높은 합의 · 종합 ${grade}등급`
      : `${activeEngines.length}개 AI 종합 분석 · ${grade}등급`;

  const finalVerdict: AiFinalVerdict = {
    oneLineVerdict,
    whyRecommended: whyRecommended.slice(0, 3),
    recommendedFor,
    watchOut,
    confidenceLabel,
  };

  const headline = oneLineVerdict;

  const alternatives = coMentions.slice(0, 3).map((co) => {
    const altReason =
      allRealText.map((txt) => extractEntityReasonFromText(txt, co.name)).find(Boolean) ||
      `${categoryName} 추천 답변에서 ${withJosa(brand, "과/와")} 함께 ${co.count}회 공동 비교된 대표 대안입니다.`;
    return {
      name: co.name,
      slug: co.slug,
      reason: trimToCompleteSentence(altReason, 108),
    };
  });

  return {
    headline,
    strengthTags,
    finalVerdict,
    engineReasons: engineReasons.slice(0, 4),
    alternatives,
  };
}
