import type {
  AiEngineId,
  CitationChannel,
  CitationGapItem,
  EngineRankMetric,
  GeoPrescription,
  GradeTier,
  SiteAuditInfo,
} from "./types";
import { AI_ENGINE_META, CHANNEL_META } from "./types";
import { cleanMarkdownForDisplay, formatDomainDisplay, withJosa } from "@/lib/utils";

/**
 * Maps GenRank API v2 model_id strings to internal normalized AiEngineId.
 */
export function normalizeEngineId(modelId: string): AiEngineId | null {
  const m = modelId.toLowerCase();
  if (m.includes("openai/") || m.includes("gpt")) return "chatgpt";
  if (m.includes("naver-ai-overview") || m.includes("naver_ai_overview")) return "naver";
  if (m.includes("naver-ai-mode") || m.includes("naver_ai_mode")) return "naver_tab";
  if (m.includes("anthropic/") || m.includes("claude")) return "claude";
  if (m.includes("google/gemini") || m.includes("gemini")) return "gemini";
  if (m.includes("google-ai-overview")) return "google_aio";
  return null;
}

/**
 * Classifies GenRank 9 source types + domain heuristics into CiteRay's 6 core channels.
 */
export function classifyCitationChannel(
  domain: string,
  rawType?: string | null,
  officialHost?: string | null
): CitationChannel {
  const cleanDomain = domain.toLowerCase().replace(/^www\./, "");
  const cleanOfficial = officialHost?.toLowerCase().replace(/^www\./, "");

  if (cleanOfficial && (cleanDomain === cleanOfficial || cleanDomain.endsWith(`.${cleanOfficial}`))) {
    return "official";
  }

  // Domain-specific Korean ecosystem precision overrides
  if (
    cleanDomain.includes("blog.naver.com") ||
    cleanDomain.includes("tistory.com") ||
    cleanDomain.includes("brunch.co.kr") ||
    cleanDomain.includes("post.naver.com") ||
    cleanDomain.includes("velog.io")
  ) {
    return "blog";
  }
  if (
    cleanDomain.includes("namu.wiki") ||
    cleanDomain.includes("wikipedia.org") ||
    cleanDomain.endsWith(".go.kr") ||
    cleanDomain.endsWith(".or.kr")
  ) {
    return "wiki";
  }
  if (
    cleanDomain.includes("cafe.naver.com") ||
    cleanDomain.includes("dcinside.com") ||
    cleanDomain.includes("fmkorea.com") ||
    cleanDomain.includes("ppomppu.co.kr") ||
    cleanDomain.includes("clien.net") ||
    cleanDomain.includes("reddit.com") ||
    cleanDomain.includes("youtube.com") ||
    cleanDomain.includes("instagram.com") ||
    cleanDomain.includes("threads.net") ||
    cleanDomain.includes("pf.kakao.com")
  ) {
    return "community";
  }
  if (
    cleanDomain.includes("shopping.naver.com") ||
    cleanDomain.includes("map.naver.com") ||
    cleanDomain.includes("place.naver.com") ||
    cleanDomain.includes("coupang.com") ||
    cleanDomain.includes("oliveyoung.co.kr") ||
    cleanDomain.includes("musinsa.com") ||
    cleanDomain.includes("daangn.com") ||
    cleanDomain.includes("modoodoc.com") ||
    cleanDomain.includes("my-doctor.io") ||
    cleanDomain.includes("kakaomap")
  ) {
    return "commerce";
  }
  if (
    cleanDomain.includes("news") ||
    cleanDomain.includes("hankyung") ||
    cleanDomain.includes("mk.co.kr") ||
    cleanDomain.includes("chosun") ||
    cleanDomain.includes("joongang") ||
    cleanDomain.includes("donga") ||
    cleanDomain.includes("zdnet") ||
    cleanDomain.includes("etnews") ||
    cleanDomain.includes("sedaily") ||
    cleanDomain.includes("mt.co.kr") ||
    cleanDomain.includes("yna.co.kr")
  ) {
    return "media";
  }

  switch ((rawType || "").toLowerCase()) {
    case "media":
      return "media";
    case "portal":
      return "blog";
    case "community":
    case "social":
      return "community";
    case "reference":
    case "public":
      return "wiki";
    case "shopping":
    case "directory":
      return "commerce";
    default:
      return "official";
  }
}

/**
 * Computes Wilson Score 95% confidence interval for a binomial proportion (mentions / trials).
 * Returns percentage bounds [0, 100].
 * Scientifically superior to naive normal approximation for small trials or extreme proportions.
 */
export function computeWilsonCI(
  mentions: number,
  trials: number,
  z = 1.96
): { rate: number; ciLow: number; ciHigh: number } {
  if (!Number.isFinite(trials) || trials <= 0) {
    return { rate: 0, ciLow: 0, ciHigh: 0 };
  }
  const safeMentions = Math.max(0, Math.min(mentions, trials));
  const p = safeMentions / trials;
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const halfWidth =
    (z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials)) / denom;

  const rate = Number((p * 100).toFixed(1));
  const ciLow = Number((Math.max(0, center - halfWidth) * 100).toFixed(1));
  const ciHigh = Number((Math.min(1, center + halfWidth) * 100).toFixed(1));
  return { rate, ciLow, ciHigh };
}

/**
 * Evaluates whether two intervals [aLow, aHigh] and [bLow, bHigh] overlap.
 * Non-overlapping 95% CIs indicate statistically solid separation.
 */
export function evaluateConfidenceSeparation(
  aLow: number,
  aHigh: number,
  bLow: number,
  bHigh: number
): "solid" | "margin" {
  if (aLow > bHigh || bLow > aHigh) {
    return "solid";
  }
  return "margin";
}

/**
 * Computes AI Model Consensus Score (0 ~ 100).
 * 100 = all active engines agree identically on the brand's mention rate.
 * Lower scores = strong divergence between engines (e.g., GPT loves it, Naver ignores it).
 */
export function computeConsensusScore(engines: EngineRankMetric[]): {
  consensusScore: number;
  favoringEngine: AiEngineId | null;
  weakestEngine: AiEngineId | null;
} {
  const active = engines.filter((e) => e.available && e.trials > 0);
  if (active.length === 0) {
    return { consensusScore: 0, favoringEngine: null, weakestEngine: null };
  }
  if (active.length === 1) {
    return {
      consensusScore: 100,
      favoringEngine: active[0].engine,
      weakestEngine: active[0].engine,
    };
  }

  const rates = active.map((e) => e.mentionRate);
  const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
  const variance =
    rates.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / rates.length;
  const stdDev = Math.sqrt(variance);

  // Max practical stdDev for [0, 100] rates is 50; normalize cleanly into 0..100
  const consensusScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 2.1)));

  const sorted = [...active].sort((a, b) => b.mentionRate - a.mentionRate);
  const favoringEngine = sorted[0].engine;
  const weakestEngine = sorted[sorted.length - 1].engine;

  return { consensusScore, favoringEngine, weakestEngine };
}

/**
 * Assigns an intuitive S~F grade tier from national rank and average mention rate.
 */
export function computeGradeTier(
  nationalRank: number | null,
  avgMentionRate: number
): GradeTier {
  if ((nationalRank !== null && nationalRank === 1) || avgMentionRate >= 72) return "S";
  if ((nationalRank !== null && nationalRank <= 3) || avgMentionRate >= 55) return "A";
  if ((nationalRank !== null && nationalRank <= 7) || avgMentionRate >= 38) return "B";
  if ((nationalRank !== null && nationalRank <= 15) || avgMentionRate >= 22) return "C";
  if ((nationalRank !== null && nationalRank <= 30) || avgMentionRate >= 10) return "D";
  return "F";
}

/**
 * Computes Citation Gap between competitor sources and my brand's sources.
 * Highlights high-impact domains that cite the competitor but under-cite my brand.
 */
export function computeCitationGaps(
  myDomains: Array<{ domain: string; count: number; channel: CitationChannel; sampleUrl?: string; engines?: AiEngineId[] }>,
  competitorDomains: Array<{ domain: string; count: number; channel: CitationChannel; sampleUrl?: string; engines?: AiEngineId[] }>
): CitationGapItem[] {
  const myMap = new Map<string, number>();
  for (const d of myDomains) {
    const key = d.domain.toLowerCase().replace(/^www\./, "");
    myMap.set(key, (myMap.get(key) || 0) + d.count);
  }

  const maxComp = Math.max(1, ...competitorDomains.map((d) => d.count));
  const gaps: CitationGapItem[] = [];

  for (const comp of competitorDomains) {
    const key = comp.domain.toLowerCase().replace(/^www\./, "");
    if (!key || key === "genrank.com") continue;
    const myCount = myMap.get(key) || 0;
    const deficit = comp.count - myCount;
    if (deficit <= 0) continue;

    const engines = comp.engines ?? [];
    const engineWeightSum = engines.reduce(
      (acc, id) => acc + (AI_ENGINE_META[id]?.weight || 0.15),
      0
    );
    const rawImpact = (deficit / maxComp) * 75 + Math.min(25, engineWeightSum * 40);
    const gapImpactScore = Math.max(12, Math.min(100, Math.round(rawImpact)));

    gaps.push({
      domain: key,
      sampleUrl: comp.sampleUrl || `https://${key}`,
      channel: comp.channel,
      competitorCount: comp.count,
      myCount,
      gapImpactScore,
      engines,
    });
  }

  return gaps.sort((a, b) => b.gapImpactScore - a.gapImpactScore).slice(0, 20);
}

/**
 * Deterministic, fact-based GEO prescription generator (zero LLM hallucination).
 */
export function generateGeoPrescriptions(params: {
  brand: string;
  competitorBrand: string;
  engines: EngineRankMetric[];
  citationGaps: CitationGapItem[];
  siteAudit: SiteAuditInfo | null;
}): GeoPrescription[] {
  const prescriptions: GeoPrescription[] = [];
  const { brand, competitorBrand, engines, citationGaps, siteAudit } = params;

  // 1. Weakest high-weight engine gap
  const majorEngines = engines.filter(
    (e) => e.available && e.trials > 0 && ["chatgpt", "naver", "claude", "gemini"].includes(e.engine)
  );
  if (majorEngines.length >= 2) {
    const sorted = [...majorEngines].sort((a, b) => a.mentionRate - b.mentionRate);
    const weakest = sorted[0];
    const strongest = sorted[sorted.length - 1];
    if (strongest.mentionRate - weakest.mentionRate >= 10) {
      const targetChannel: CitationChannel =
        weakest.engine === "naver" || weakest.engine === "naver_tab" ? "blog" : "media";
      prescriptions.push({
        priority: 1,
        channel: targetChannel,
        targetEngine: weakest.engine,
        title: `${AI_ENGINE_META[weakest.engine].label} 추천 편차 보강`,
        actionDetail: `${brand}의 ${AI_ENGINE_META[strongest.engine].label} 언급률(${strongest.mentionRate}%) 대비 ${AI_ENGINE_META[weakest.engine].label}(${weakest.mentionRate}%)이 ${(strongest.mentionRate - weakest.mentionRate).toFixed(1)}%p 낮습니다. ${
          weakest.engine === "naver"
            ? "네이버 블로그·플레이스 기반 최신 후기 및 비교 아티클 인용 밀도를 높이세요."
            : "신뢰도 높은 언론 비교 기사 및 구조화된 공식 스펙 페이지 확보가 우선입니다."
        }`,
        metricBasis: `엔진 편차 -${(strongest.mentionRate - weakest.mentionRate).toFixed(1)}%p`,
      });
    }
  }

  // 2. Top Citation Gap channel action
  if (citationGaps.length > 0) {
    const topGap = citationGaps[0];
    const chLabel = CHANNEL_META[topGap.channel].label;
    prescriptions.push({
      priority: prescriptions.length === 0 ? 1 : 2,
      channel: topGap.channel,
      targetEngine: topGap.engines[0] || "all",
      title: `경쟁사 대비 '${chLabel}' 핵심 출처 갭 해소`,
      actionDetail: `${competitorBrand} 관련 답변에서 ${formatDomainDisplay(topGap.domain)} 인용은 ${topGap.competitorCount}회입니다. ${brand} 관련 답변에서는 ${topGap.myCount ? `${topGap.myCount}회입니다` : "수집된 출처 목록에 없습니다"}. 해당 사이트에서 브랜드 정보가 어떻게 소개되는지 확인하세요.`,
      metricBasis: `Gap Impact ${topGap.gapImpactScore}/100 (${formatDomainDisplay(topGap.domain)})`,
    });
  }

  // 3. Site AI Crawler & llms.txt technical GEO audit (unique GenRank API v2 data!)
  if (siteAudit) {
    const closedCrawlers = siteAudit.crawlers
      ? Object.entries(siteAudit.crawlers)
          .filter(([, status]) => status === "closed")
          .map(([bot]) => bot)
      : [];

    if (closedCrawlers.length > 0) {
      prescriptions.push({
        priority: 1,
        channel: "official",
        targetEngine: "all",
        title: `공식 사이트(${siteAudit.host}) AI 크롤러 차단 해제 검토`,
        actionDetail: `robots.txt 분석 결과 ${closedCrawlers.slice(0, 3).join(", ")} 봇 접근이 차단(closed)되어 있습니다. 제품·가격·FAQ 경로에 대한 AI 검색 봇 허용 시 공식 출처 인용률이 개선됩니다.`,
        metricBasis: `차단 크롤러 ${closedCrawlers.length}종 감지`,
      });
    } else if (siteAudit.llmsTxt === false) {
      prescriptions.push({
        priority: 3,
        channel: "official",
        targetEngine: "all",
        title: `공식 도메인(${siteAudit.host})에 /llms.txt 도입`,
        actionDetail: `현재 공식 사이트에 llms.txt 파일이 탐지되지 않았습니다. 핵심 서비스 설명, 비교 우위, 공식 FAQ URL을 요약한 /llms.txt를 배포해 AI 모델의 공식 인용 정확도를 높이세요.`,
        metricBasis: `llms.txt 미감지 · sitemap ${siteAudit.sitemap ? "존재" : "미감지"}`,
      });
    }
  }

  // Fallback constructive prescription if fewer than 3
  if (prescriptions.length < 3) {
    prescriptions.push({
      priority: 3,
      channel: "wiki",
      targetEngine: "all",
      title: "브랜드 엔티티 신뢰 기반(위키·공식 FAQ) 정합성 유지",
      actionDetail: `주요 AI 답변 원문에서 ${brand}의 핵심 속성(가격·차별점·최신 출시 정보)이 일관되게 인용되도록 공식 사이트 구조화 데이터(JSON-LD)와 최신 릴리스 노트를 주간 단위로 갱신하세요.`,
      metricBasis: "주간 에디션 방어 전략",
    });
  }

  return prescriptions.slice(0, 3);
}

/**
 * Safely splits AI answer plain text into highlight tokens without dangerouslySetInnerHTML.
 * Prevents XSS and cleanly distinguishes brand mentions vs competitor mentions.
 */
export interface HighlightSegment {
  text: string;
  kind: "plain" | "brand" | "competitor";
}

export function tokenizeEvidenceText(
  rawText: string,
  brand: string,
  competitor?: string
): HighlightSegment[] {
  if (!rawText) return [];
  const escapedBrand = brand.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedComp =
    competitor && competitor.trim() && competitor.trim() !== brand.trim()
      ? competitor.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      : "";

  if (!escapedBrand) return [{ text: rawText, kind: "plain" }];

  const pattern = escapedComp
    ? `(${escapedBrand}|${escapedComp})`
    : `(${escapedBrand})`;
  const regex = new RegExp(pattern, "gi");

  const parts = rawText.split(regex);
  const brandLower = brand.trim().toLowerCase();
  const compLower = competitor?.trim().toLowerCase() || "";

  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === brandLower) return { text: part, kind: "brand" as const };
      if (compLower && lower === compLower) return { text: part, kind: "competitor" as const };
      return { text: part, kind: "plain" as const };
    });
}

/**
 * Extracts a complete, readable 1~2 sentence excerpt mentioning the brand WITHOUT mid-word
 * or mid-sentence truncation (no leading "…서 " fragments, no cut Korean syllables).
 */
export function extractEvidenceExcerpt(
  answerText: string,
  brand: string,
  maxLength = 150
): string {
  if (!answerText) return "답변 원문이 수집되지 않았습니다.";
  const stripped = answerText.replace(/^\[요약 데이터\]\s*/, "");
  const cleaned = cleanMarkdownForDisplay(stripped)
    .replace(/\r?\n+/g, "\n")
    .trim();
  if (!cleaned) return "답변 원문이 수집되지 않았습니다.";

  const singleLine = cleaned.replace(/\s+/g, " ").trim();
  // If the entire answer/summary already fits cleanly, return it whole with ZERO truncation!
  if (singleLine.length <= maxLength) {
    return singleLine;
  }

  // Split into complete sentences / bullet lines so we NEVER chop the start of a sentence
  const sentences = cleaned
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[•·\-*]\s*/, "").replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 6);

  const brandLower = brand.trim().toLowerCase();
  const matchingIndices: number[] = [];
  sentences.forEach((s, idx) => {
    if (brandLower && s.toLowerCase().includes(brandLower)) {
      matchingIndices.push(idx);
    }
  });

  // Prefer a descriptive sentence mentioning the brand (>= 18 chars) over a bare heading
  const primaryIdx =
    matchingIndices.find((idx) => sentences[idx].length >= 18) ??
    matchingIndices[0] ??
    0;

  let chosen = sentences[primaryIdx] || singleLine;

  // If the chosen sentence is short and the next sentence also fits, include it for richer context
  const nextSentence = sentences[primaryIdx + 1];
  if (
    nextSentence &&
    chosen.length < Math.floor(maxLength * 0.55) &&
    chosen.length + 1 + nextSentence.length <= maxLength
  ) {
    chosen = `${chosen} ${nextSentence}`;
  }

  if (chosen.length <= maxLength) {
    return chosen;
  }

  // Only if a single sentence itself exceeds maxLength, trim cleanly at a Korean word/clause boundary
  const slice = chosen.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(maxLength * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,·:;\-–—\s]+$/, "")}…`;
}
