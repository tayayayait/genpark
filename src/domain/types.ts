export type AiEngineId =
  | "chatgpt"
  | "naver"
  | "claude"
  | "gemini"
  | "google_aio"
  | "naver_tab";

export type CitationChannel =
  | "official"
  | "media"
  | "blog"
  | "community"
  | "wiki"
  | "commerce";

export type GradeTier = "S" | "A" | "B" | "C" | "D" | "F";
export type QuotaMode = "live_hybrid" | "snapshot_only" | "demo_offline";

export interface EngineMetadata {
  id: AiEngineId;
  modelId: string;
  label: string;
  shortTag: string;
  provider: string;
  weight: number;
  collection: "api" | "serp";
  color: string;
  shape: "circle" | "triangle" | "diamond" | "square" | "hex" | "ring";
}

export const AI_ENGINE_META: Record<AiEngineId, EngineMetadata> = {
  chatgpt: {
    id: "chatgpt",
    modelId: "openai/gpt-6-luna",
    label: "ChatGPT (GPT-6 Luna)",
    shortTag: "GPT",
    provider: "OpenAI",
    weight: 0.25,
    collection: "api",
    color: "#10B981",
    shape: "circle",
  },
  naver: {
    id: "naver",
    modelId: "serpapi/naver-ai-overview",
    label: "네이버 AI 브리핑",
    shortTag: "NVR",
    provider: "Naver",
    weight: 0.23,
    collection: "serp",
    color: "#22C55E",
    shape: "triangle",
  },
  claude: {
    id: "claude",
    modelId: "anthropic/claude-haiku-5.5",
    label: "Claude Haiku 5.5",
    shortTag: "CLD",
    provider: "Anthropic",
    weight: 0.19,
    collection: "api",
    color: "#F97316",
    shape: "diamond",
  },
  gemini: {
    id: "gemini",
    modelId: "google/gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    shortTag: "GMN",
    provider: "Google",
    weight: 0.16,
    collection: "api",
    color: "#60A5FA",
    shape: "square",
  },
  google_aio: {
    id: "google_aio",
    modelId: "serpapi/google-ai-overview",
    label: "Google AI Overviews",
    shortTag: "GAIO",
    provider: "Google",
    weight: 0.09,
    collection: "serp",
    color: "#38BDF8",
    shape: "hex",
  },
  naver_tab: {
    id: "naver_tab",
    modelId: "serpapi/naver-ai-mode",
    label: "네이버 AI 탭",
    shortTag: "NTAB",
    provider: "Naver",
    weight: 0.08,
    collection: "serp",
    color: "#4ADE80",
    shape: "ring",
  },
};

export const CORE_ENGINE_IDS: AiEngineId[] = [
  "chatgpt",
  "naver",
  "claude",
  "gemini",
  "google_aio",
  "naver_tab",
];

export const CHANNEL_META: Record<
  CitationChannel,
  { id: CitationChannel; label: string; shortLabel: string; color: string }
> = {
  official: { id: "official", label: "공식 홈페이지", shortLabel: "공식", color: "#38BDF8" },
  media: { id: "media", label: "언론/미디어", shortLabel: "언론", color: "#A78BFA" },
  blog: { id: "blog", label: "네이버 블로그/포털", shortLabel: "블로그", color: "#4ADE80" },
  community: { id: "community", label: "커뮤니티/소셜", shortLabel: "커뮤니티", color: "#FB923C" },
  wiki: { id: "wiki", label: "위키/백과·공공", shortLabel: "위키", color: "#94A3B8" },
  commerce: { id: "commerce", label: "커머스/디렉토리", shortLabel: "커머스", color: "#F472B6" },
};

export type GenRankSourceType =
  | "portal"
  | "directory"
  | "social"
  | "community"
  | "shopping"
  | "media"
  | "public"
  | "reference"
  | "other";

export const GENRANK_SOURCE_TYPES: GenRankSourceType[] = [
  "portal",
  "directory",
  "social",
  "community",
  "shopping",
  "media",
  "public",
  "reference",
  "other",
];

export const GENRANK_SOURCE_TYPE_META: Record<
  GenRankSourceType,
  {
    id: GenRankSourceType;
    label: string;
    shortLabel: string;
    description: string;
    color: string;
    bg: string;
    border: string;
  }
> = {
  portal: {
    id: "portal",
    label: "포털 · 블로그",
    shortLabel: "포털/블로그",
    description: "네이버 블로그, 티스토리 등 국내 포털 기반 콘텐츠",
    color: "#15803D",
    bg: "#F0FDF4",
    border: "#BBF7D0",
  },
  directory: {
    id: "directory",
    label: "디렉토리 · 지도 · 앱",
    shortLabel: "디렉토리/지도",
    description: "네이버 지도·플레이스, 앱스토어, 당근, 전문 디렉토리",
    color: "#0038FF",
    bg: "#EDF1FF",
    border: "#C4D2FF",
  },
  social: {
    id: "social",
    label: "소셜 · 영상",
    shortLabel: "소셜/영상",
    description: "유튜브, 인스타그램, 카카오톡 채널 등 소셜 미디어",
    color: "#D93E00",
    bg: "#FFF1EB",
    border: "#FFCBB5",
  },
  community: {
    id: "community",
    label: "커뮤니티 · 포럼",
    shortLabel: "커뮤니티",
    description: "네이버 카페, 레딧, 클리앙 등 실사용자 토론 커뮤니티",
    color: "#B45309",
    bg: "#FFFBEB",
    border: "#FDE68A",
  },
  shopping: {
    id: "shopping",
    label: "쇼핑 · 커머스",
    shortLabel: "쇼핑/커머스",
    description: "네이버 쇼핑, 쿠팡, 올리브영, 무신사 등 상품·리뷰",
    color: "#BE185D",
    bg: "#FDF2F8",
    border: "#FBCFE8",
  },
  media: {
    id: "media",
    label: "언론 · 미디어",
    shortLabel: "언론/미디어",
    description: "국내외 주요 뉴스 매체, 경제지, IT 전문 언론사",
    color: "#6D28D9",
    bg: "#F5F3FF",
    border: "#DDD6FE",
  },
  public: {
    id: "public",
    label: "공공 · 기관",
    shortLabel: "공공/기관",
    description: "정부·지자체(.go.kr), 협회·비영리 공공 데이터",
    color: "#0369A1",
    bg: "#F0F9FF",
    border: "#BAE6FD",
  },
  reference: {
    id: "reference",
    label: "위키 · 백과",
    shortLabel: "위키/백과",
    description: "나무위키, 위키백과 등 엔티티 지식 백과사전",
    color: "#334155",
    bg: "#F1F5F9",
    border: "#CBD5E1",
  },
  other: {
    id: "other",
    label: "공식 · 전문 사이트",
    shortLabel: "공식/기타",
    description: "브랜드 공식 홈페이지 및 분야별 전문 정보 웹",
    color: "#1E40AF",
    bg: "#EFF6FF",
    border: "#BFDBFE",
  },
};

export type PlatformCoverageStatus = "active" | "recent_4w" | "archived";
export type PlatformCoverageType = "llm_api" | "search_serp";
export type PlatformRecommendationState = "recommended" | "not_recommended" | "unmeasured";

export interface PlatformCoverageItem {
  id: string;
  engineId: AiEngineId | null;
  modelId: string;
  name: string;
  modelVersion: string;
  provider: string;
  platformType: PlatformCoverageType;
  status: PlatformCoverageStatus;
  weight: number;
  recommended: PlatformRecommendationState;
  rank: number | null;
  meanRank: number | null;
  mentionRate: number | null;
  mentions: number;
  trials: number;
  ciLow: number;
  ciHigh: number;
  citationCount: number;
  indexAsked: number | null;
  indexCitedAnswers: number | null;
  color: string;
  retiredAt: string | null;
  legacyVersions: Array<{
    modelId: string;
    name: string;
    mentions: number;
    trials: number;
    meanRank: number | null;
  }>;
}

export interface BrandCategoryCoverageItem {
  key: string;
  name: string;
  level: 1 | 2 | 3;
  rank: number | null;
  score: number;
  isPrimary: boolean;
  recommended: boolean;
}

export interface BrandSourceCoverageItem {
  domain: string;
  displayDomain: string;
  rawType: GenRankSourceType;
  channel: CitationChannel;
  answers: number;
  questions: number;
  surfaces: number;
  sampleUrl: string;
  engines: AiEngineId[];
  scope: "brand" | "global_index";
}

export interface GenRankSourceTypeMetric {
  type: GenRankSourceType;
  brandDomainCount: number;
  brandMentionCount: number;
  indexResponses: number;
  indexShare: number;
  topSampleDomains: string[];
}

export interface GenRankCategoryItem {
  key: string;
  parentKey: string | null;
  parentName: string | null;
  nameKo: string;
  nameEn: string;
  level: 1 | 2;
  brands: number;
  questions: number;
  leaders: Array<{
    slug: string;
    name: string;
    score: number;
    inSnapshot: boolean;
  }>;
}

export interface GenRankSupportCatalog {
  edition: string;
  methodologyVersion: string;
  totalModelsTracked: number;
  activePlatformCount: number;
  recentPlatformCount: number;
  archivedPlatformCount: number;
  totalCategoriesInIndex: number;
  loadedCategoriesCount: number;
  activeRegionsCount: number;
  l1Categories: GenRankCategoryItem[];
  l2Categories: GenRankCategoryItem[];
  globalSourceTypes: Array<{
    type: GenRankSourceType;
    totalResponses: number;
    sharePercent: number;
    topDomains: string[];
  }>;
  globalTopDomains: BrandSourceCoverageItem[];
}

export interface CitationItem {
  url: string;
  domain: string;
  title: string;
  channel: CitationChannel;
  rawType?: string | null;
  count?: number;
}

export interface EngineRankMetric {
  engine: AiEngineId;
  modelName: string;
  weight: number;
  rank: number | null;
  mentionRate: number; // 0 ~ 100 (%)
  mentions: number;
  trials: number;
  ciLow: number; // Wilson 95% CI lower (%)
  ciHigh: number; // Wilson 95% CI upper (%)
  meanRank: number | null;
  weeklyDelta: number | null;
  significance: "solid" | "margin" | "unranked";
  promptText: string;
  questionSlug?: string;
  answerText: string;
  evidenceExcerpt: string;
  citations: CitationItem[];
  available: boolean;
}

export interface CitationGapItem {
  domain: string;
  sampleUrl: string;
  channel: CitationChannel;
  competitorCount: number;
  myCount: number;
  gapImpactScore: number; // 0 ~ 100
  engines: AiEngineId[];
}

export interface SiteAuditInfo {
  host: string;
  citedAnswers: number | null;
  https: boolean | null;
  robots: string | null;
  sitemap: boolean | null;
  llmsTxt: boolean | null;
  crawlers: Record<string, string> | null;
  linkingDomains: number | null;
  pageRank: number | null;
}

export interface GeoPrescription {
  priority: 1 | 2 | 3;
  channel: CitationChannel;
  targetEngine: AiEngineId | "all";
  title: string;
  actionDetail: string;
  metricBasis: string;
}

export interface PlaceRecommendationReason {
  engine: AiEngineId;
  rank: number;
  summary: string;
  quote: string;
}

export interface RecommendedPlace {
  id: string;
  slug: string;
  name: string;
  consensusRank: number;
  aiCount: number;
  recommendedBy: Array<{
    engine: AiEngineId;
    rank: number;
    mentionRate: number | null;
  }>;
  highlightTags: string[];
  bestFor: string;
  aiVerdict?: string;
  reasons: PlaceRecommendationReason[];
  locationHint: string | null;
  roadAddress: string | null;
  phone: string | null;
  coords: [number, number]; // [lng, lat]
  coordAccuracy: "exact" | "neighborhood" | "unlocated";
  dataTier?: "weekly_live" | "recent_4w";
  matchesSelectedDistrict?: boolean;
  rawLocationContext?: string;
  externalLinks: {
    naverMapUrl: string;
    kakaoMapUrl: string;
    officialUrl: string | null;
  };
}

export interface AiFinalVerdict {
  oneLineVerdict: string;
  whyRecommended: string[];
  recommendedFor: string;
  watchOut: string;
  confidenceLabel: string;
}

export interface BrandDecisionInsights {
  headline: string;
  strengthTags: string[];
  finalVerdict: AiFinalVerdict;
  engineReasons: Array<{
    engine: AiEngineId;
    rank: number | null;
    summary: string;
  }>;
  alternatives: Array<{
    name: string;
    slug: string;
    reason: string;
  }>;
}

export interface BrandXRayResponse {
  edition: string;
  methodologyVersion: string;
  quotaMode: QuotaMode;
  dataSourceNote: string;
  entityId: string;
  slug: string;
  brand: string;
  categoryKey: string;
  categoryName: string;
  competitorBrand: string;
  competitorSlug: string;
  summary: {
    grade: GradeTier;
    nationalRank: number | null;
    weightedScore: number;
    avgMentionRate: number;
    avgWeeklyDelta: number | null;
    consensusScore: number; // 0 ~ 100
    favoringEngine: AiEngineId | null;
    weakestEngine: AiEngineId | null;
    overallSignificance: "solid" | "margin" | "unranked";
    ciBandWidth: number;
    topChannel: CitationChannel;
    uniqueDomainCount: number;
    availableEngineCount: number;
  };
  siteAudit: SiteAuditInfo | null;
  engines: EngineRankMetric[];
  coMentions: Array<{
    id: string;
    slug: string;
    name: string;
    count: number;
  }>;
  weeklyHistory: Array<{
    edition: string;
    rank: number | null;
    score: number | null;
    competitorRank: number | null;
  }>;
  weeklyAttribution: {
    deltaRank: number | null;
    addedDomains: string[];
    droppedDomains: string[];
    summaryText: string;
    trendCategoryName?: string;
  };
  citationGaps: CitationGapItem[];
  geoPrescriptions: GeoPrescription[];
  decisionInsights: BrandDecisionInsights;
  topQuestions: Array<{
    slug: string;
    text: string;
    mentions: number;
    trials: number;
    meanRank: number | null;
  }>;
  allPlatforms: PlatformCoverageItem[];
  brandCategories: BrandCategoryCoverageItem[];
  brandSources: BrandSourceCoverageItem[];
  sourceTypeSummary: GenRankSourceTypeMetric[];
}

export interface LocalRegionSummary {
  regionId: string;
  slug: string;
  regionName: string;
  shortName: string;
  province: string;
  level: string;
  aliases: string[];
  coords: [number, number];
  isMetroArea: boolean;
  publishedLeafCount: number;
  availableIndustryKeys: string[];
  isCurrentIndustryPublished: boolean;
  /** Nationwide 17-province -> 229-sigungu resolution context */
  requestedAdmin?: {
    slug: string;
    provinceCode: string;
    provinceName: string;
    name: string;
    displayName: string;
    commercialDistricts: string[];
    coords: [number, number];
    coverageMode: "direct" | "unpublished_industry";
    sourceRegionSlug?: string;
    sourceRegionShortName: string;
    distanceKm: number;
    matchedLocalCount: number;
  };
  nearbyAvailableRegions?: Array<{
    slug: string;
    shortName: string;
    province: string;
    distanceKm: number;
  }>;
  adjacentRecommendation?: {
    regionSlug: string;
    regionShortName: string;
    distanceKm: number;
    places: RecommendedPlace[];
  } | null;
  totalExtractedPlacesCount?: number;
  industryKey: string;
  industryName: string;
  hasLiveDetail: boolean;
  chatgptTop1: string;
  naverTop1: string;
  isDisputed: boolean;
  disputeScore: number; // 0 ~ 100
  sampleQuestion: string;
  questionSlug?: string;
  topBrandsByEngine: Partial<
    Record<
      AiEngineId,
      Array<{ brand: string; slug: string; rank: number; mentionRate: number | null; ciLow: number | null; ciHigh: number | null }>
    >
  >;
  channelBreakdown: Record<CitationChannel, number>;
  topDomains: Array<{ domain: string; channel: CitationChannel; count: number; sampleUrl?: string }>;
  recommendedPlaces: RecommendedPlace[];
  enrichmentProvider: "ncp_maps" | "naver_local" | "kakao_local" | "genrank_builtin";
}

export const LOCAL_INDUSTRIES = [
  {
    key: "services-health-dental",
    name: "치과",
    shortName: "치과",
    highlights: "야간·주말 진료, 전문의 협진, 과잉진료 여부, 접근성",
  },
  {
    key: "services-health-dermatology",
    name: "피부과",
    shortName: "피부과",
    highlights: "피부과 전문의 여부, 레이저·리프팅·여드름 특화, 1인실·상담 꼼꼼함",
  },
  {
    key: "services-health-oriental",
    name: "한의원",
    shortName: "한의원",
    highlights: "추나요법·체형교정, 통증·교통사고 특화, 야간·주말 진료, 친절 상담",
  },
  {
    key: "services-health-orthopedics",
    name: "정형외과",
    shortName: "정형외과",
    highlights: "도수·재활치료, 척추·관절 전문의, 비수술 치료, 주차·접근성",
  },
  {
    key: "services-fitness-gyms",
    name: "헬스장",
    shortName: "헬스장",
    highlights: "24시간 운영, PT·맞춤 코칭, GX·필라테스, 기구·주차 편의",
  },
  {
    key: "services-beauty-hair",
    name: "미용실",
    shortName: "미용실",
    highlights: "커트·펌·염색 강점, 1인샵·프라이빗, 두피 클리닉, 가격·예약 편의",
  },
  {
    key: "places-cafes",
    name: "카페",
    shortName: "카페",
    highlights: "디저트·베이커리, 대형·뷰맛집, 커피 퀄리티, 데이트·작업 분위기",
  },
  {
    key: "services-education-english",
    name: "영어학원",
    shortName: "영어학원",
    highlights: "성인 회화·토익·오픽 특화, 소수정예·1:1, 원어민 수업, 초등·유아 과정",
  },
] as const;

export interface QuotaStatus {
  mode: QuotaMode;
  dailyLimit: number;
  dailySoftCap: number;
  dailyUsed: number;
  dailyRemaining: number;
  monthLimit: number | null;
  monthRemaining: number | null;
  latestEdition: string;
  methodologyVersion: string;
  lastSyncedAt: string;
  cacheEntries: number;
}
