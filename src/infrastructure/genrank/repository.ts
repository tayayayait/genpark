import fs from "node:fs";
import path from "node:path";
import {
  classifyCitationChannel,
  computeCitationGaps,
  computeConsensusScore,
  computeGradeTier,
  computeWilsonCI,
  evaluateConfidenceSeparation,
  extractEvidenceExcerpt,
  generateGeoPrescriptions,
  normalizeEngineId,
} from "@/domain/analytics";
import {
  buildBrandDecisionInsights,
  buildRecommendedPlaces,
} from "@/domain/place-insights";
import { KOREA_REGION_GEO, haversineDistanceKm } from "@/domain/korea-region-coords";
import {
  getAdminDistrictBySlug,
  resolveGenRankSourceForAdminDistrict,
  searchAllKoreanAdminDistricts,
} from "@/domain/korea-admin-regions";
import { enrichPlacesWithNcpGeocode } from "@/infrastructure/places/ncp-geocode";
import { enrichPlacesWithNaverLocal, hasNaverLocalApiKey } from "@/infrastructure/places/naver-local";
import { enrichPlacesWithKakaoLocal, hasKakaoLocalApiKey } from "@/infrastructure/places/kakao-local";
import type {
  AiEngineId,
  BrandCategoryCoverageItem,
  BrandSourceCoverageItem,
  BrandXRayResponse,
  CitationChannel,
  CitationItem,
  EngineRankMetric,
  GenRankCategoryItem,
  GenRankSourceType,
  GenRankSourceTypeMetric,
  GenRankSupportCatalog,
  GradeTier,
  LocalRegionSummary,
  PlatformCoverageItem,
  QuotaStatus,
  SiteAuditInfo,
} from "@/domain/types";
import {
  AI_ENGINE_META,
  CHANNEL_META,
  CORE_ENGINE_IDS,
  GENRANK_SOURCE_TYPES,
  LOCAL_INDUSTRIES,
} from "@/domain/types";
import { formatDomainDisplay, withJosa } from "@/lib/utils";
import { fetchGenRankJson, getCacheEntryCount, hasGenRankApiKey } from "./client";
import { getGlobalQuotaGuard } from "./quota-guard";

export { LOCAL_INDUSTRIES };

interface RawSnapshot {
  generatedAt: string;
  source: string;
  latestWeek: string;
  methodologyVersion: string;
  quotaObserved?: {
    limit?: string | null;
    remaining?: string | null;
    monthLimit?: string | null;
    monthRemaining?: string | null;
  };
  models?: any;
  modelsRegional?: any;
  runs?: any;
  sources?: any;
  categories?: any;
  regions?: any;
  entityOverviews?: Record<string, any>;
  categoryData?: Record<string, { rankings?: any; matrix?: any; citations?: any }>;
  questionResults?: Record<string, any>;
  regionalSamples?: Record<string, { questions?: any[]; result?: any }>;
}

let cachedSnapshot: RawSnapshot | null = null;
let cachedSnapshotMtime = 0;

function loadSnapshot(): RawSnapshot {
  const snapshotPath = path.join(process.cwd(), "data", "live-snapshot.json");
  try {
    if (fs.existsSync(snapshotPath)) {
      const stat = fs.statSync(snapshotPath);
      if (cachedSnapshot && cachedSnapshotMtime === stat.mtimeMs) {
        return cachedSnapshot;
      }
      const parsed = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as RawSnapshot;
      cachedSnapshot = parsed;
      cachedSnapshotMtime = stat.mtimeMs;
      return parsed;
    }
  } catch {
    // Fallback to probe directory assembly below
  }

  // Fallback: assemble from data/probe if live-snapshot.json hasn't finished yet
  const probeDir = path.join(process.cwd(), "data", "probe");
  const readProbe = (name: string) => {
    const p = path.join(probeDir, name);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
  };

  const entityOverviews: Record<string, any> = {};
  const questionResults: Record<string, any> = {};
  const regionalSamples: Record<string, any> = {};
  const categoryData: Record<string, any> = {};

  if (fs.existsSync(probeDir)) {
    for (const file of fs.readdirSync(probeDir)) {
      if (file.startsWith("overview-") && file.endsWith(".json")) {
        const obj = readProbe(file);
        if (obj?.entity?.slug) entityOverviews[obj.entity.slug] = obj;
      } else if (file.startsWith("qres-") && file.endsWith(".json")) {
        const obj = readProbe(file);
        if (obj?.question?.slug) questionResults[obj.question.slug] = obj;
      } else if (file.startsWith("reg-res-") && file.endsWith(".json")) {
        const regSlug = file.replace(/^reg-res-/, "").replace(/\.json$/, "");
        regionalSamples[regSlug] = { result: readProbe(file), questions: [] };
      } else if (file.startsWith("cat-matrix-") && file.endsWith(".json")) {
        const catKey = file.replace(/^cat-matrix-/, "").replace(/\.json$/, "");
        categoryData[catKey] = {
          matrix: readProbe(file),
          rankings: readProbe(`cat-rank-${catKey}.json`),
          citations: readProbe(`cat-cit-${catKey}.json`),
        };
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    source: "GenRank.com API v2",
    latestWeek: readProbe("runs.json")?.runs?.[0]?.week_start || "2026-12-20",
    methodologyVersion: readProbe("models.json")?.meta?.methodology_version || "7.2",
    models: readProbe("models.json"),
    modelsRegional: readProbe("models-regional.json"),
    runs: readProbe("runs.json"),
    sources: readProbe("sources.json"),
    categories: readProbe("categories.json"),
    regions: readProbe("regions.json"),
    entityOverviews,
    categoryData,
    questionResults,
    regionalSamples,
  };
}

function parseSiteAudit(site: any): SiteAuditInfo | null {
  if (!site || !site.host) return null;
  return {
    host: String(site.host),
    citedAnswers: typeof site.cited_answers === "number" ? site.cited_answers : null,
    https: site.reading?.https ?? null,
    robots: site.reading?.robots ?? null,
    sitemap: site.reading?.sitemap ?? null,
    llmsTxt: site.reading?.llms_txt ?? null,
    crawlers: site.reading?.crawlers ?? null,
    linkingDomains: site.links?.linking_domains ?? null,
    pageRank: site.links?.rank?.pagerank ?? null,
  };
}

function findOverviewInSnapshot(snap: RawSnapshot, query: string): { slug: string; overview: any } | null {
  const overviews = snap.entityOverviews || {};
  const q = query.trim().toLowerCase();

  for (const [slug, ov] of Object.entries(overviews)) {
    const name = String(ov?.entity?.name || "").toLowerCase();
    const aliases: string[] = (ov?.entity?.aliases || []).map((a: string) => a.toLowerCase());
    if (
      slug.toLowerCase() === q ||
      name === q ||
      aliases.includes(q) ||
      name.includes(q) ||
      q.includes(name)
    ) {
      return { slug, overview: ov };
    }
  }
  return null;
}

function pickBestCategoryForEntity(overview: any, snap: RawSnapshot, categoryOverride?: string) {
  const cats: any[] = overview?.categories || [];
  if (categoryOverride) {
    const exact = cats.find((c) => c.key === categoryOverride);
    if (exact) return exact;
  }
  // Prefer a category where we also have rich categoryData (matrix/rankings/citations)
  const withCatData = cats.find((c) => snap.categoryData?.[c.key]);
  if (withCatData) return withCatData;
  // Prefer broad level-2 category if it has significantly more score/questions & top rank (e.g. 숨고 -> 홈 서비스)
  const level2 = cats
    .filter((c) => c.level === 2)
    .sort((a, b) => (a.rank || 999) - (b.rank || 999) || (b.score || 0) - (a.score || 0));
  if (level2[0] && (level2[0].rank || 99) <= 5 && (level2[0].score || 0) >= 300) {
    return level2[0];
  }
  // Otherwise pick the highest-ranked level 2 or 3 category, breaking ties by highest score
  const specific = cats
    .filter((c) => c.level >= 2)
    .sort((a, b) => (a.rank || 999) - (b.rank || 999) || (b.score || 0) - (a.score || 0));
  return specific[0] || cats[0] || { key: "services", name_ko: "서비스", rank: null, score: 0 };
}

function buildEngineMetricsFromOverviewAndQuestion(params: {
  brandName: string;
  officialHost?: string | null;
  overview: any;
  questionResult: any | null;
  matrixRow: any | null;
  competitorMatrixRow: any | null;
  categoryCitations: any | null;
}): EngineRankMetric[] {
  const {
    brandName,
    officialHost,
    overview,
    questionResult,
    matrixRow,
    competitorMatrixRow,
    categoryCitations,
  } = params;

  // Aggregate per-model 4w mentions & trials across overview.questions
  const agg = new Map<
    AiEngineId,
    { mentions: number; trials: number; rankSum: number; rankCount: number }
  >();

  for (const q of overview?.questions || []) {
    for (const m of q.models || []) {
      const id = normalizeEngineId(m.model_id || "");
      if (!id) continue;
      const prev = agg.get(id) || { mentions: 0, trials: 0, rankSum: 0, rankCount: 0 };
      prev.mentions += Number(m.mentions || 0);
      prev.trials += Number(m.trials || 0);
      if (typeof m.mean_rank === "number" && m.mentions > 0) {
        prev.rankSum += m.mean_rank * m.mentions;
        prev.rankCount += m.mentions;
      }
      agg.set(id, prev);
    }
  }

  // Build map of competitor CIs from category matrix (if available) for significance testing
  const compCiMap = new Map<AiEngineId, { ciLow: number; ciHigh: number }>();
  if (competitorMatrixRow?.cells) {
    for (const cell of competitorMatrixRow.cells) {
      const id = normalizeEngineId(cell.model_id || "");
      if (!id || !(cell.trials > 0)) continue;
      const ci = computeWilsonCI(Number(cell.mentions || 0), Number(cell.trials || 0));
      compCiMap.set(id, { ciLow: ci.ciLow, ciHigh: ci.ciHigh });
    }
  }

  // Fallback matrix row for this entity
  const myMatrixMap = new Map<AiEngineId, { mentions: number; trials: number }>();
  if (matrixRow?.cells) {
    for (const cell of matrixRow.cells) {
      const id = normalizeEngineId(cell.model_id || "");
      if (!id) continue;
      myMatrixMap.set(id, {
        mentions: Number(cell.mentions || 0),
        trials: Number(cell.trials || 0),
      });
    }
  }

  // Index actual responses from questionResult by engine
  const qRespMap = new Map<AiEngineId, any>();
  if (questionResult?.responses) {
    for (const r of questionResult.responses) {
      const id = normalizeEngineId(r.model_id || "");
      if (id && !qRespMap.has(id)) {
        qRespMap.set(id, r);
      }
    }
  }

  const overviewSources: any[] = overview?.sources || [];

  return CORE_ENGINE_IDS.map((engineId) => {
    const meta = AI_ENGINE_META[engineId];
    const fromOverview = agg.get(engineId);
    const fromMatrix = myMatrixMap.get(engineId);
    const qResp = qRespMap.get(engineId);

    // Prefer overview question-level mentions/trials (brand-specific), fallback to category matrix
    const mentions =
      fromOverview && fromOverview.trials > 0
        ? fromOverview.mentions
        : fromMatrix?.mentions ?? 0;
    const trials =
      fromOverview && fromOverview.trials > 0
        ? fromOverview.trials
        : fromMatrix?.trials ?? 0;

    const wilson = computeWilsonCI(mentions, trials);
    const available = trials > 0 || Boolean(qResp);

    // Extract actual rank in live answer or mean_rank from 4w aggregate
    const matchedEntity = (qResp?.entities || []).find(
      (e: any) =>
        String(e.name || "").toLowerCase() === brandName.toLowerCase() ||
        String(e.slug || "").toLowerCase() === String(overview?.entity?.slug || "").toLowerCase()
    );

    const meanRank =
      fromOverview && fromOverview.rankCount > 0
        ? Number((fromOverview.rankSum / fromOverview.rankCount).toFixed(1))
        : matchedEntity?.rank ?? null;

    const displayRank =
      typeof matchedEntity?.rank === "number"
        ? matchedEntity.rank
        : meanRank !== null
          ? Math.max(1, Math.round(meanRank))
          : null;

    // Citations from actual question response; fallback to overview/category citations
    let citations: CitationItem[] = [];
    if (qResp?.citations && qResp.citations.length > 0) {
      citations = qResp.citations.slice(0, 8).map((c: any) => ({
        url: String(c.url || `https://${c.domain}`),
        domain: String(c.domain || "").replace(/^www\./, ""),
        title: String(c.title || c.domain || "출처 문서"),
        channel: classifyCitationChannel(String(c.domain || ""), c.type, officialHost),
        rawType: c.type,
        count: 1,
      }));
    } else if (!qResp?.response_text && overviewSources.length > 0) {
      citations = overviewSources.slice(0, 5).map((s: any) => ({
        url: `https://${s.domain}`,
        domain: String(s.domain || "").replace(/^www\./, ""),
        title: `${s.domain} (4주간 ${s.answers}회 인용)`,
        channel: classifyCitationChannel(String(s.domain || ""), s.type, officialHost),
        rawType: s.type,
        count: Number(s.answers || 1),
      }));
    } else if (!qResp?.response_text && categoryCitations?.domains?.length) {
      citations = categoryCitations.domains.slice(0, 4).map((d: any) => ({
        url: d.urls?.[0]?.url || `https://${d.domain}`,
        domain: String(d.domain || "").replace(/^www\./, ""),
        title: d.urls?.[0]?.title || `${d.domain}`,
        channel: classifyCitationChannel(String(d.domain || ""), d.type, officialHost),
        rawType: d.type,
        count: Number(d.responses || 1),
      }));
    }

    const promptText =
      questionResult?.question?.text ||
      overview?.questions?.[0]?.text ||
      `${brandName} 관련 추천 질문`;

    const answerText =
      qResp?.response_text ||
      `[요약 데이터] 최근 4주간 총 ${trials}회 질문 중 ${mentions}회(${wilson.rate}%) ${withJosa(brandName, "을/를")} 추천했습니다.${
        meanRank ? ` 평균 추천 순위는 ${meanRank}위입니다.` : ""
      }`;

    const compCi = compCiMap.get(engineId);
    // Compare only measurements from the same category matrix, never unlike question sets.
    const categoryCI = fromMatrix && fromMatrix.trials > 0
      ? computeWilsonCI(fromMatrix.mentions, fromMatrix.trials)
      : null;
    const significance = compCi && categoryCI
      ? evaluateConfidenceSeparation(categoryCI.ciLow, categoryCI.ciHigh, compCi.ciLow, compCi.ciHigh)
      : "unranked";

    return {
      engine: engineId,
      modelName: meta.label,
      weight: meta.weight,
      rank: displayRank,
      mentionRate: wilson.rate,
      mentions,
      trials,
      ciLow: wilson.ciLow,
      ciHigh: wilson.ciHigh,
      meanRank,
      weeklyDelta: null,
      significance,
      promptText,
      questionSlug: questionResult?.question?.slug || overview?.questions?.[0]?.slug,
      answerText,
      evidenceExcerpt: extractEvidenceExcerpt(answerText, brandName, 150),
      citations,
      available,
    };
  });
}

function normalizeRawSourceType(raw?: string | null): GenRankSourceType {
  const val = String(raw || "other").toLowerCase().trim();
  if (
    val === "portal" ||
    val === "directory" ||
    val === "social" ||
    val === "community" ||
    val === "shopping" ||
    val === "media" ||
    val === "public" ||
    val === "reference" ||
    val === "other"
  ) {
    return val;
  }
  return "other";
}

interface ExtraPlatformDescriptor {
  id: string;
  match: (modelId: string) => boolean;
  name: string;
  defaultModelId: string;
  defaultModelVersion: string;
  provider: string;
  platformType: "llm_api" | "search_serp";
  color: string;
}

const EXTRA_PLATFORM_FAMILIES: ExtraPlatformDescriptor[] = [
  {
    id: "google_ai_mode",
    match: (m) => m.includes("google-ai-mode") || m.includes("google_ai_mode"),
    name: "Google AI Mode",
    defaultModelId: "serpapi/google-ai-mode",
    defaultModelVersion: "Google AI Mode",
    provider: "Google",
    platformType: "search_serp",
    color: "#2563EB",
  },
  {
    id: "bing_copilot",
    match: (m) => m.includes("bing-copilot") || m.includes("copilot"),
    name: "Microsoft Copilot",
    defaultModelId: "serpapi/bing-copilot",
    defaultModelVersion: "Microsoft Copilot",
    provider: "Microsoft",
    platformType: "search_serp",
    color: "#0EA5E9",
  },
  {
    id: "perplexity",
    match: (m) => m.includes("perplexity/") || m.includes("sonar"),
    name: "Perplexity Sonar",
    defaultModelId: "perplexity/sonar",
    defaultModelVersion: "Sonar",
    provider: "Perplexity",
    platformType: "llm_api",
    color: "#0D9488",
  },
  {
    id: "grok",
    match: (m) => m.includes("x-ai/") || m.includes("grok"),
    name: "xAI Grok",
    defaultModelId: "x-ai/grok-4.3",
    defaultModelVersion: "Grok 4.3",
    provider: "xAI",
    platformType: "llm_api",
    color: "#334155",
  },
  {
    id: "meta_ai",
    match: (m) => m.includes("meta/") || m.includes("meta-llama/") || m.includes("llama") || m.includes("muse-spark"),
    name: "Meta AI",
    defaultModelId: "meta/muse-spark-1.3-contributor",
    defaultModelVersion: "Meta AI (Muse Spark 1.3)",
    provider: "Meta",
    platformType: "llm_api",
    color: "#1D4ED8",
  },
  {
    id: "deepseek",
    match: (m) => m.includes("deepseek/") || m.includes("deepseek"),
    name: "DeepSeek",
    defaultModelId: "deepseek/deepseek-v3.2",
    defaultModelVersion: "DeepSeek V3.2",
    provider: "DeepSeek",
    platformType: "llm_api",
    color: "#4F46E5",
  },
  {
    id: "glm",
    match: (m) => m.includes("z-ai/") || m.includes("glm"),
    name: "Z.AI GLM",
    defaultModelId: "z-ai/glm-4.7",
    defaultModelVersion: "GLM 4.7",
    provider: "Z.AI",
    platformType: "llm_api",
    color: "#7C3AED",
  },
  {
    id: "minimax",
    match: (m) => m.includes("minimax/") || m.includes("minimax"),
    name: "MiniMax",
    defaultModelId: "minimax/minimax-m2",
    defaultModelVersion: "MiniMax M2",
    provider: "MiniMax",
    platformType: "llm_api",
    color: "#DB2777",
  },
];

const CORE_ENGINE_DISPLAY_NAME: Record<AiEngineId, string> = {
  chatgpt: "ChatGPT",
  naver: "네이버 AI 브리핑",
  claude: "Claude",
  gemini: "Gemini",
  google_aio: "Google AI Overviews",
  naver_tab: "네이버 AI 탭",
};

const CORE_ENGINE_LIGHT_HEX: Record<AiEngineId, string> = {
  chatgpt: "#059669",
  naver: "#16A34A",
  claude: "#FF4D00",
  gemini: "#0038FF",
  google_aio: "#0284C7",
  naver_tab: "#15803D",
};

function buildAllPlatformCoverage(params: {
  snap: RawSnapshot;
  overview: any;
  engines: EngineRankMetric[];
}): PlatformCoverageItem[] {
  const { snap, overview, engines } = params;

  // 1. Exact per-model_id 4w aggregation from overview.questions
  const exactStats = new Map<
    string,
    { mentions: number; trials: number; rankSum: number; rankCount: number }
  >();
  for (const q of overview?.questions || []) {
    for (const m of q.models || []) {
      const mid = String(m.model_id || "");
      if (!mid) continue;
      const prev = exactStats.get(mid) || { mentions: 0, trials: 0, rankSum: 0, rankCount: 0 };
      const mentions = Number(m.mentions || 0);
      const trials = Number(m.trials || 0);
      prev.mentions += mentions;
      prev.trials += trials;
      if (typeof m.mean_rank === "number" && mentions > 0) {
        prev.rankSum += m.mean_rank * mentions;
        prev.rankCount += mentions;
      }
      exactStats.set(mid, prev);
    }
  }

  // 2. Index-wide surface coverage from snap.sources.surfaces
  const surfaceMap = new Map<string, { asked: number; citedAnswers: number }>();
  for (const s of snap.sources?.surfaces || []) {
    if (s.model_id) {
      surfaceMap.set(String(s.model_id), {
        asked: Number(s.asked || 0),
        citedAnswers: Number(s.cited_answers || 0),
      });
    }
  }

  // 3. Collect metadata for active & retired models from snap.models
  const activeModelsList: any[] = snap.models?.models || [];
  const retiredModelsList: any[] = snap.models?.retired || [];
  const engineById = new Map<AiEngineId, EngineRankMetric>(engines.map((e) => [e.engine, e]));

  const items: PlatformCoverageItem[] = [];
  const claimedModelIds = new Set<string>();

  // A. All 6 active national GenRank platforms (preserving canonical order)
  for (const engId of CORE_ENGINE_IDS) {
    const meta = AI_ENGINE_META[engId];
    const activeApiModel = activeModelsList.find(
      (m) => normalizeEngineId(String(m.model_id || "")) === engId
    );
    const activeModelId = String(activeApiModel?.model_id || meta.modelId);
    const activeVersion = String(activeApiModel?.name || meta.label);
    const metric = engineById.get(engId);
    const surface = surfaceMap.get(activeModelId);
    claimedModelIds.add(activeModelId);

    // Gather retired legacy versions belonging to this active engine family
    const legacyVersions: PlatformCoverageItem["legacyVersions"] = [];
    for (const r of retiredModelsList) {
      const rMid = String(r.model_id || "");
      if (!rMid || rMid === activeModelId) continue;
      if (normalizeEngineId(rMid) === engId) {
        claimedModelIds.add(rMid);
        const st = exactStats.get(rMid);
        legacyVersions.push({
          modelId: rMid,
          name: String(r.name || rMid),
          mentions: st?.mentions ?? 0,
          trials: st?.trials ?? 0,
          meanRank:
            st && st.rankCount > 0 ? Number((st.rankSum / st.rankCount).toFixed(1)) : null,
        });
      }
    }

    const trials = metric?.trials ?? 0;
    const mentions = metric?.mentions ?? 0;
    const recommended: PlatformCoverageItem["recommended"] =
      trials > 0 ? (mentions > 0 ? "recommended" : "not_recommended") : "unmeasured";

    items.push({
      id: engId,
      engineId: engId,
      modelId: activeModelId,
      name: CORE_ENGINE_DISPLAY_NAME[engId],
      modelVersion: activeVersion,
      provider: String(activeApiModel?.provider || meta.provider),
      platformType:
        (activeApiModel?.collection || meta.collection) === "serp" ? "search_serp" : "llm_api",
      status: "active",
      weight: typeof activeApiModel?.weight === "number" ? activeApiModel.weight : meta.weight,
      recommended,
      rank: metric?.rank ?? null,
      meanRank: metric?.meanRank ?? null,
      mentionRate: trials > 0 ? (metric?.mentionRate ?? 0) : null,
      mentions,
      trials,
      ciLow: metric?.ciLow ?? 0,
      ciHigh: metric?.ciHigh ?? 0,
      citationCount: metric?.citations.length ?? 0,
      indexAsked: surface?.asked ?? null,
      indexCitedAnswers: surface?.citedAnswers ?? null,
      color: CORE_ENGINE_LIGHT_HEX[engId],
      retiredAt: null,
      legacyVersions,
    });
  }

  // B. All additional & historical platforms from GenRank's /models retired list & 4w measurements
  for (const fam of EXTRA_PLATFORM_FAMILIES) {
    const matchedRetired = retiredModelsList.filter((r) =>
      fam.match(String(r.model_id || "").toLowerCase())
    );
    const matchedExactIds = Array.from(exactStats.keys()).filter((mid) =>
      fam.match(mid.toLowerCase())
    );
    const allIds = Array.from(
      new Set([...matchedRetired.map((r) => String(r.model_id)), ...matchedExactIds])
    );

    if (allIds.length === 0) continue;

    let totalMentions = 0;
    let totalTrials = 0;
    let rankSum = 0;
    let rankCount = 0;

    const legacyVersions: PlatformCoverageItem["legacyVersions"] = [];
    for (const mid of allIds) {
      claimedModelIds.add(mid);
      const st = exactStats.get(mid);
      if (st) {
        totalMentions += st.mentions;
        totalTrials += st.trials;
        rankSum += st.rankSum;
        rankCount += st.rankCount;
      }
      const rMeta = matchedRetired.find((r) => String(r.model_id) === mid);
      legacyVersions.push({
        modelId: mid,
        name: String(rMeta?.name || mid),
        mentions: st?.mentions ?? 0,
        trials: st?.trials ?? 0,
        meanRank:
          st && st.rankCount > 0 ? Number((st.rankSum / st.rankCount).toFixed(1)) : null,
      });
    }

    const primaryMeta = matchedRetired[0];
    const wilson = computeWilsonCI(totalMentions, totalTrials);
    const meanRank = rankCount > 0 ? Number((rankSum / rankCount).toFixed(1)) : null;
    const rank = meanRank !== null ? Math.max(1, Math.round(meanRank)) : null;
    const status: PlatformCoverageItem["status"] = totalTrials > 0 ? "recent_4w" : "archived";
    const recommended: PlatformCoverageItem["recommended"] =
      totalTrials > 0 ? (totalMentions > 0 ? "recommended" : "not_recommended") : "unmeasured";

    items.push({
      id: fam.id,
      engineId: null,
      modelId: String(primaryMeta?.model_id || fam.defaultModelId),
      name: fam.name,
      modelVersion: String(primaryMeta?.name || fam.defaultModelVersion),
      provider: String(primaryMeta?.provider || fam.provider),
      platformType: fam.platformType,
      status,
      weight: 0,
      recommended,
      rank,
      meanRank,
      mentionRate: totalTrials > 0 ? wilson.rate : null,
      mentions: totalMentions,
      trials: totalTrials,
      ciLow: totalTrials > 0 ? wilson.ciLow : 0,
      ciHigh: totalTrials > 0 ? wilson.ciHigh : 0,
      citationCount: 0,
      indexAsked: null,
      indexCitedAnswers: null,
      color: fam.color,
      retiredAt: primaryMeta?.retired_at ? String(primaryMeta.retired_at).slice(0, 10) : null,
      legacyVersions: legacyVersions.length > 1 ? legacyVersions : [],
    });
  }

  // C. Safety net: include any unclaimed model_id present in snapshot or live overview so ZERO platforms are ever omitted
  const unclaimedIds = new Set<string>([
    ...activeModelsList.map((m) => String(m.model_id || "")),
    ...retiredModelsList.map((m) => String(m.model_id || "")),
    ...Array.from(exactStats.keys()),
  ]);
  for (const mid of unclaimedIds) {
    if (!mid || claimedModelIds.has(mid)) continue;
    const metaObj =
      activeModelsList.find((m) => String(m.model_id) === mid) ||
      retiredModelsList.find((m) => String(m.model_id) === mid);
    const st = exactStats.get(mid);
    const trials = st?.trials ?? 0;
    const mentions = st?.mentions ?? 0;
    const wilson = computeWilsonCI(mentions, trials);
    const meanRank = st && st.rankCount > 0 ? Number((st.rankSum / st.rankCount).toFixed(1)) : null;

    items.push({
      id: mid.replace(/[^a-zA-Z0-9_-]/g, "_"),
      engineId: null,
      modelId: mid,
      name: String(metaObj?.name || mid),
      modelVersion: String(metaObj?.name || mid),
      provider: String(metaObj?.provider || mid.split("/")[0] || "AI"),
      platformType: mid.includes("serpapi/") ? "search_serp" : "llm_api",
      status: trials > 0 ? "recent_4w" : "archived",
      weight: typeof metaObj?.weight === "number" ? metaObj.weight : 0,
      recommended: trials > 0 ? (mentions > 0 ? "recommended" : "not_recommended") : "unmeasured",
      rank: meanRank !== null ? Math.max(1, Math.round(meanRank)) : null,
      meanRank,
      mentionRate: trials > 0 ? wilson.rate : null,
      mentions,
      trials,
      ciLow: trials > 0 ? wilson.ciLow : 0,
      ciHigh: trials > 0 ? wilson.ciHigh : 0,
      citationCount: 0,
      indexAsked: null,
      indexCitedAnswers: null,
      color: "#475569",
      retiredAt: metaObj?.retired_at ? String(metaObj.retired_at).slice(0, 10) : null,
      legacyVersions: [],
    });
  }

  return items;
}

function buildBrandCategoriesCoverage(
  overview: any,
  primaryCategoryKey: string
): BrandCategoryCoverageItem[] {
  const rawCats: any[] = overview?.categories || [];
  return rawCats
    .map((c: any) => ({
      key: String(c.key || ""),
      name: String(c.name_ko || c.name_en || c.key || ""),
      level: (c.level === 1 || c.level === 2 || c.level === 3 ? c.level : 2) as 1 | 2 | 3,
      rank: typeof c.rank === "number" ? c.rank : null,
      score: Number(Number(c.score || 0).toFixed(1)),
      isPrimary: String(c.key) === primaryCategoryKey,
      recommended: typeof c.rank === "number" && c.rank > 0,
    }))
    .filter((c) => c.key.length > 0)
    .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999) || b.score - a.score);
}

function buildBrandSourcesAndTypeSummary(params: {
  snap: RawSnapshot;
  overview: any;
  engines: EngineRankMetric[];
  officialHost?: string | null;
}): {
  brandSources: BrandSourceCoverageItem[];
  sourceTypeSummary: GenRankSourceTypeMetric[];
} {
  const { snap, overview, engines, officialHost } = params;
  const sourceMap = new Map<string, BrandSourceCoverageItem>();

  // 1. All overview.sources (brand-level aggregated 4w citations)
  for (const s of overview?.sources || []) {
    const cleanDomain = String(s.domain || "").toLowerCase().replace(/^www\./, "");
    if (!cleanDomain || cleanDomain === "genrank.com") continue;
    const rawType = normalizeRawSourceType(s.type);
    sourceMap.set(cleanDomain, {
      domain: cleanDomain,
      displayDomain: formatDomainDisplay(cleanDomain),
      rawType,
      channel: classifyCitationChannel(cleanDomain, rawType, officialHost),
      answers: Number(s.answers || 1),
      questions: Number(s.questions || 1),
      surfaces: Number(s.surfaces || 1),
      sampleUrl: `https://${cleanDomain}`,
      engines: [],
      scope: "brand",
    });
  }

  // 2. Merge live per-engine citations so no URL/domain from actual answers is omitted
  for (const eng of engines) {
    for (const cit of eng.citations) {
      const cleanDomain = String(cit.domain || "").toLowerCase().replace(/^www\./, "");
      if (!cleanDomain || cleanDomain === "genrank.com") continue;
      const existing = sourceMap.get(cleanDomain);
      if (existing) {
        if (!existing.engines.includes(eng.engine)) {
          existing.engines.push(eng.engine);
        }
        if (cit.url && existing.sampleUrl === `https://${cleanDomain}`) {
          existing.sampleUrl = cit.url;
        }
        existing.surfaces = Math.max(existing.surfaces, existing.engines.length);
      } else {
        const rawType = normalizeRawSourceType(cit.rawType);
        sourceMap.set(cleanDomain, {
          domain: cleanDomain,
          displayDomain: formatDomainDisplay(cleanDomain),
          rawType,
          channel: cit.channel,
          answers: Number(cit.count || 1),
          questions: 1,
          surfaces: 1,
          sampleUrl: cit.url || `https://${cleanDomain}`,
          engines: [eng.engine],
          scope: "brand",
        });
      }
    }
  }

  const brandSources = Array.from(sourceMap.values()).sort(
    (a, b) => b.answers - a.answers || b.surfaces - a.surfaces
  );

  // 3. Build complete 9-type summary (ALL GenRank source types, zero omissions)
  const indexTypeTotals = new Map<GenRankSourceType, number>();
  let grandTotalIndex = 0;
  for (const t of snap.sources?.types || []) {
    const rt = normalizeRawSourceType(t.type);
    const total = (t.by_model || []).reduce(
      (acc: number, m: any) => acc + Number(m.responses || 0),
      0
    );
    indexTypeTotals.set(rt, (indexTypeTotals.get(rt) || 0) + total);
    grandTotalIndex += total;
  }

  const indexDomainsByType = new Map<GenRankSourceType, string[]>();
  for (const d of snap.sources?.domains || []) {
    const dom = String(d.domain || "").toLowerCase().replace(/^www\./, "");
    if (!dom || dom === "genrank.com") continue;
    const rt = normalizeRawSourceType(d.type);
    const list = indexDomainsByType.get(rt) || [];
    if (list.length < 3) {
      list.push(formatDomainDisplay(dom));
      indexDomainsByType.set(rt, list);
    }
  }

  const sourceTypeSummary: GenRankSourceTypeMetric[] = GENRANK_SOURCE_TYPES.map((type) => {
    const matchingBrand = brandSources.filter((s) => s.rawType === type);
    const indexResponses = indexTypeTotals.get(type) || 0;
    return {
      type,
      brandDomainCount: matchingBrand.length,
      brandMentionCount: matchingBrand.reduce((acc, s) => acc + s.answers, 0),
      indexResponses,
      indexShare:
        grandTotalIndex > 0 ? Number(((indexResponses / grandTotalIndex) * 100).toFixed(1)) : 0,
      topSampleDomains:
        matchingBrand.length > 0
          ? matchingBrand.slice(0, 3).map((s) => s.displayDomain)
          : indexDomainsByType.get(type) || [],
    };
  });

  return { brandSources, sourceTypeSummary };
}

export function resolveDefaultBrandForCategory(categoryKey: string): string | null {
  const snap = loadSnapshot();
  const cats: any[] = snap.categories?.categories || [];
  const target = cats.find((c) => c.key === categoryKey);
  if (target?.leaders?.length) {
    const inSnap = target.leaders.find((l: any) => snap.entityOverviews?.[l.slug]);
    if (inSnap) return String(inSnap.slug);
    return String(target.leaders[0].slug || target.leaders[0].name);
  }
  // Fallback: check if any snapshot entity belongs to this category
  for (const [slug, ov] of Object.entries(snap.entityOverviews || {})) {
    if ((ov?.categories || []).some((c: any) => c.key === categoryKey)) {
      return slug;
    }
  }
  return null;
}

export function getGenRankSupportCatalog(): GenRankSupportCatalog {
  const snap = loadSnapshot();
  const rawCats: any[] = snap.categories?.categories || [];
  const snapshotSlugs = new Set(Object.keys(snap.entityOverviews || {}));

  const l1Map = new Map<string, string>();
  for (const c of rawCats) {
    if (c.level === 1) {
      l1Map.set(String(c.key), String(c.name_ko || c.name_en || c.key));
    }
  }

  const mapCat = (c: any): GenRankCategoryItem => ({
    key: String(c.key),
    parentKey: c.parent_key ? String(c.parent_key) : null,
    parentName: c.parent_key ? l1Map.get(String(c.parent_key)) || null : null,
    nameKo: String(c.name_ko || c.name_en || c.key),
    nameEn: String(c.name_en || c.key),
    level: (c.level === 1 ? 1 : 2) as 1 | 2,
    brands: Number(c.brands || 0),
    questions: Number(c.questions || 0),
    leaders: (c.leaders || []).slice(0, 5).map((l: any) => ({
      slug: String(l.slug || l.name),
      name: String(l.name || l.slug),
      score: Number(Number(l.score || 0).toFixed(1)),
      inSnapshot: snapshotSlugs.has(String(l.slug || "")),
    })),
  });

  const l1Categories = rawCats
    .filter((c) => c.level === 1)
    .map(mapCat)
    .sort((a, b) => b.brands - a.brands);

  const l2Categories = rawCats
    .filter((c) => c.level === 2)
    .map(mapCat)
    .sort((a, b) => b.brands - a.brands);

  // Global source types (all 9)
  const indexTypeTotals = new Map<GenRankSourceType, number>();
  let totalIndexResp = 0;
  for (const t of snap.sources?.types || []) {
    const rt = normalizeRawSourceType(t.type);
    const total = (t.by_model || []).reduce(
      (acc: number, m: any) => acc + Number(m.responses || 0),
      0
    );
    indexTypeTotals.set(rt, (indexTypeTotals.get(rt) || 0) + total);
    totalIndexResp += total;
  }

  const globalTopDomains: BrandSourceCoverageItem[] = (snap.sources?.domains || [])
    .filter((d: any) => String(d.domain || "").toLowerCase() !== "genrank.com")
    .map((d: any) => {
      const cleanDomain = String(d.domain || "").toLowerCase().replace(/^www\./, "");
      const rawType = normalizeRawSourceType(d.type);
      return {
        domain: cleanDomain,
        displayDomain: formatDomainDisplay(cleanDomain),
        rawType,
        channel: classifyCitationChannel(cleanDomain, rawType),
        answers: Number(d.responses || 0),
        questions: Number(d.questions || 0),
        surfaces: (d.by_model || []).filter((m: any) => Number(m.responses || 0) > 0).length || 1,
        sampleUrl: `https://${cleanDomain}`,
        engines: (d.by_model || [])
          .filter((m: any) => Number(m.responses || 0) > 0)
          .map((m: any) => normalizeEngineId(String(m.model_id || "")))
          .filter(Boolean) as AiEngineId[],
        scope: "global_index" as const,
      };
    });

  const globalSourceTypes = GENRANK_SOURCE_TYPES.map((type) => {
    const totalResponses = indexTypeTotals.get(type) || 0;
    return {
      type,
      totalResponses,
      sharePercent:
        totalIndexResp > 0 ? Number(((totalResponses / totalIndexResp) * 100).toFixed(1)) : 0,
      topDomains: globalTopDomains
        .filter((d) => d.rawType === type)
        .slice(0, 3)
        .map((d) => d.displayDomain),
    };
  });

  const activeRegionsCount = (snap.regions?.regions || []).filter(
    (r: any) => (r.leaves || []).length > 0
  ).length;
  const activeCount = (snap.models?.models || []).length || 6;
  const retiredCount = (snap.models?.retired || []).length;

  return {
    edition: snap.latestWeek || "2026-12-20",
    methodologyVersion: snap.methodologyVersion || "7.2",
    totalModelsTracked: activeCount + retiredCount,
    activePlatformCount: activeCount,
    recentPlatformCount: 2,
    archivedPlatformCount: 6,
    totalCategoriesInIndex: Number(snap.categories?.total || rawCats.length),
    loadedCategoriesCount: rawCats.length,
    activeRegionsCount: activeRegionsCount || 75,
    l1Categories,
    l2Categories,
    globalSourceTypes,
    globalTopDomains,
  };
}

export function getQuotaStatus(): QuotaStatus {
  const snap = loadSnapshot();
  const guard = getGlobalQuotaGuard();
  const hasKey = hasGenRankApiKey();

  // A snapshot records a past measurement, not the current API key's remaining quota.
  const latest = guard.getState();
  return {
    mode: guard.getMode(hasKey),
    dailyLimit: latest.dailyLimit,
    dailySoftCap: latest.dailySoftCap,
    dailyUsed: latest.usedCount,
    dailyRemaining: Math.max(0, latest.dailyLimit - latest.usedCount),
    monthLimit: latest.monthLimit,
    monthRemaining: latest.monthRemaining,
    latestEdition: snap.latestWeek || "2026-12-20",
    methodologyVersion: snap.methodologyVersion || "7.2",
    lastSyncedAt: snap.generatedAt,
    cacheEntries: getCacheEntryCount() + Object.keys(snap.entityOverviews || {}).length,
  };
}

export function getFeaturedBrandsList(): Array<{
  slug: string;
  name: string;
  categoryKey: string;
  categoryName: string;
  rank: number | null;
  mentionRate: number;
  grade: GradeTier;
  categoriesCount: number;
  sourcesCount: number;
}> {
  const snap = loadSnapshot();
  const list: Array<{
    slug: string;
    name: string;
    categoryKey: string;
    categoryName: string;
    rank: number | null;
    mentionRate: number;
    grade: GradeTier;
    categoriesCount: number;
    sourcesCount: number;
  }> = [];

  for (const [slug, ov] of Object.entries(snap.entityOverviews || {})) {
    const bestCat = pickBestCategoryForEntity(ov, snap);
    // Compute active-engine average mention rate consistently with getBrandXRay
    const engineAgg = new Map<AiEngineId, { mentions: number; trials: number }>();
    for (const q of ov?.questions || []) {
      for (const m of q.models || []) {
        const id = normalizeEngineId(m.model_id || "");
        if (!id) continue;
        const prev = engineAgg.get(id) || { mentions: 0, trials: 0 };
        prev.mentions += Number(m.mentions || 0);
        prev.trials += Number(m.trials || 0);
        engineAgg.set(id, prev);
      }
    }
    const engineRates = Array.from(engineAgg.values())
      .filter((v) => v.trials > 0)
      .map((v) => computeWilsonCI(v.mentions, v.trials).rate);
    const consistentRate =
      engineRates.length > 0
        ? Number((engineRates.reduce((a, b) => a + b, 0) / engineRates.length).toFixed(1))
        : Number(((ov?.entity?.score_summary?.inclusion_rate_4w || 0) * 100).toFixed(1));
    const rank = typeof bestCat.rank === "number" ? bestCat.rank : null;
    list.push({
      slug,
      name: String(ov?.entity?.name || slug),
      categoryKey: bestCat.key,
      categoryName: bestCat.name_ko || bestCat.key,
      rank,
      mentionRate: consistentRate,
      grade: computeGradeTier(rank, consistentRate),
      categoriesCount: (ov?.categories || []).length,
      sourcesCount: (ov?.sources || []).length,
    });
  }
  return list;
}

export async function searchCatalog(query: string, localOnly = false): Promise<{
  brands: Array<{ slug: string; name: string; subtitle: string; inSnapshot: boolean }>;
  categories: Array<{ key: string; name: string; brandsCount: number }>;
  regions: Array<{ slug: string; name: string; province: string }>;
}> {
  const snap = loadSnapshot();
  const q = query.trim().toLowerCase();

  // 1. Snapshot brands
  const brandMap = new Map<string, { slug: string; name: string; subtitle: string; inSnapshot: boolean }>();
  for (const [slug, ov] of Object.entries(snap.entityOverviews || {})) {
    const name = String(ov?.entity?.name || slug);
    const aliases: string[] = ov?.entity?.aliases || [];
    const hit =
      !q ||
      slug.toLowerCase().includes(q) ||
      name.toLowerCase().includes(q) ||
      aliases.some((a) => a.toLowerCase().includes(q));
    if (hit) {
      const cat = pickBestCategoryForEntity(ov, snap);
      brandMap.set(slug, {
        slug,
        name,
        subtitle: `${cat.name_ko} · #${cat.rank ?? "-"}`,
        inSnapshot: true,
      });
    }
  }

  // Also include leaders from snapshot categories
  for (const cat of snap.categories?.categories || []) {
    for (const leader of cat.leaders || []) {
      if (brandMap.has(leader.slug)) continue;
      if (!q || leader.name.toLowerCase().includes(q) || leader.slug.toLowerCase().includes(q)) {
        brandMap.set(leader.slug, {
          slug: leader.slug,
          name: leader.name,
          subtitle: `${cat.name_ko} · 리더`,
          inSnapshot: Boolean(snap.entityOverviews?.[leader.slug]),
        });
      }
    }
  }

  // 2. Categories
  const categories = (snap.categories?.categories || [])
    .filter(
      (c: any) =>
        c.brands > 0 &&
        (!q ||
          String(c.name_ko || "").toLowerCase().includes(q) ||
          String(c.name_en || "").toLowerCase().includes(q) ||
          String(c.key || "").toLowerCase().includes(q))
    )
    .slice(0, 6)
    .map((c: any) => ({
      key: c.key,
      name: c.name_ko,
      brandsCount: c.brands,
    }));

  // 3. All 229 Korean Si/Gun/Gu + Commercial Hubs (전국 전 지역 검색)
  const regions = q
    ? searchAllKoreanAdminDistricts(q, 8).map((d) => ({
        slug: d.slug,
        name: d.displayName,
        province: d.provinceName,
      }))
    : (snap.regions?.regions || [])
        .filter((r: any) => (r.leaves || []).length > 0)
        .slice(0, 6)
        .map((r: any) => ({
          slug: r.slug,
          name: KOREA_REGION_GEO[r.slug]?.shortName || r.name_ko,
          province: KOREA_REGION_GEO[r.slug]?.province || r.name_ko,
        }));

  // 4. Optional Live entity search when local snapshot has < 2 hits and query >= 2 chars
  if (!localOnly && q.length >= 2 && brandMap.size < 2) {
    const live = await fetchGenRankJson<any>(
      `/entities/search?language=ko&q=${encodeURIComponent(query.trim())}&limit=6`
    );
    for (const e of live?.entities || []) {
      if (!brandMap.has(e.slug)) {
        brandMap.set(e.slug, {
          slug: e.slug,
          name: e.name,
          subtitle: e.type || "GenRank 실시간 검색",
          inSnapshot: false,
        });
      }
    }
  }

  return {
    brands: Array.from(brandMap.values()).slice(0, 8),
    categories,
    regions,
  };
}

export async function getBrandXRay(
  brandQuery: string,
  categoryOverride?: string
): Promise<BrandXRayResponse | null> {
  const snap = loadSnapshot();
  const guard = getGlobalQuotaGuard();
  const quotaMode = guard.getMode(hasGenRankApiKey());

  // 1. Resolve entity overview (Snapshot first -> Live API on demand)
  let resolved = findOverviewInSnapshot(snap, brandQuery);
  let fromLiveApi = false;

  if (!resolved) {
    // Try direct slug lookup first, else search then overview
    let liveOverview = await fetchGenRankJson<any>(
      `/entities/${encodeURIComponent(brandQuery.trim())}/overview?language=ko`
    );
    if (!liveOverview?.entity) {
      const searchRes = await fetchGenRankJson<any>(
        `/entities/search?language=ko&q=${encodeURIComponent(brandQuery.trim())}&limit=3`
      );
      const firstSlug = searchRes?.entities?.[0]?.slug;
      if (firstSlug) {
        liveOverview = await fetchGenRankJson<any>(
          `/entities/${encodeURIComponent(firstSlug)}/overview?language=ko`
        );
      }
    }
    if (liveOverview?.entity) {
      resolved = { slug: liveOverview.entity.slug, overview: liveOverview };
      fromLiveApi = true;
    }
  }

  if (!resolved) {
    return null;
  }

  const { slug, overview } = resolved;
  const brandName = String(overview.entity.name || slug);
  const officialHost = overview.entity.site?.host || overview.entity.website || null;
  const bestCat = pickBestCategoryForEntity(overview, snap, categoryOverride);
  const catData = snap.categoryData?.[bestCat.key] || null;

  // Find matching questionResult (with full AI response_text) in snapshot
  let questionResult: any | null = null;
  for (const q of overview.questions || []) {
    if (q.slug && snap.questionResults?.[q.slug]) {
      questionResult = snap.questionResults[q.slug];
      break;
    }
  }
  // If fetched live and still no question text, fetch top active question result (1 call, cached)
  if (!questionResult && fromLiveApi && overview.questions?.[0]?.slug) {
    questionResult = await fetchGenRankJson<any>(
      `/questions/${encodeURIComponent(overview.questions[0].slug)}/results?language=ko`
    );
  }

  // Compare co-mentioned brands only when both overviews have source data for the same week.
  const rankingsList: any[] = catData?.rankings?.rankings || [];
  const myRankingRow = rankingsList.find(
    (r) => r.slug === slug || r.id === overview.entity.id
  );
  const compRankingRow = rankingsList.find(
    (r) => r.slug !== slug && r.id !== overview.entity.id
  );

  const hasComparableSources = (candidate: any) => {
    const other = snap.entityOverviews?.[candidate?.slug];
    return candidate?.slug !== slug && other?.sources?.length > 0 &&
      other.meta?.week_start === overview.meta?.week_start;
  };
  const primaryCoMention = (overview.co_mentions || []).find(hasComparableSources) ||
    rankingsList.find(hasComparableSources) ||
    (overview.co_mentions || []).find((c: any) => c.slug !== slug);
  const competitorBrand =
    primaryCoMention?.name || compRankingRow?.name || "카테고리 1위 경쟁사";
  const competitorSlug = primaryCoMention?.slug || compRankingRow?.slug || "";

  const matrixRows: any[] = catData?.matrix?.rows || [];
  const myMatrixRow = matrixRows.find((r) => r.slug === slug || r.id === overview.entity.id) || null;
  const compMatrixRow = matrixRows.find((r) => r.slug === competitorSlug) || null;

  const engines = buildEngineMetricsFromOverviewAndQuestion({
    brandName,
    officialHost,
    overview,
    questionResult,
    matrixRow: myMatrixRow,
    competitorMatrixRow: compMatrixRow,
    categoryCitations: catData?.citations || null,
  });

  const { consensusScore, favoringEngine, weakestEngine } = computeConsensusScore(engines);
  const activeEngines = engines.filter((e) => e.available && e.trials > 0);
  const avgMentionRate =
    activeEngines.length > 0
      ? Number(
          (
            activeEngines.reduce((sum, e) => sum + e.mentionRate, 0) / activeEngines.length
          ).toFixed(1)
        )
      : Number(((overview.entity.score_summary?.inclusion_rate_4w || 0) * 100).toFixed(1));

  // Weekly trend history from overview.trend
  const matchingTrend =
    (overview.trend || []).find((t: any) => t.category?.key === bestCat.key) ||
    overview.trend?.[0] ||
    null;

  const compOverview = competitorSlug ? snap.entityOverviews?.[competitorSlug] : null;
  const compTrend = compOverview?.trend?.find(
    (t: any) => t.category?.key === matchingTrend?.category?.key
  );
  const weeklyHistory = (matchingTrend?.points || []).map((pt: any) => ({
    edition: String(pt.week_start),
    rank: typeof pt.rank === "number" ? pt.rank : null,
    score: typeof pt.score === "number" ? pt.score : null,
    competitorRank: compTrend?.points?.find((p: any) => p.week_start === pt.week_start)?.rank ?? null,
  }));

  let avgWeeklyDelta: number | null = null;
  if (myRankingRow && typeof myRankingRow.previous_rank === "number") {
    avgWeeklyDelta = myRankingRow.previous_rank - myRankingRow.rank;
  } else if (weeklyHistory.length >= 2) {
    const prev = weeklyHistory[weeklyHistory.length - 2].rank;
    const curr = weeklyHistory[weeklyHistory.length - 1].rank;
    if (prev !== null && curr !== null) {
      avgWeeklyDelta = prev - curr;
    }
  }

  // Gather my domains & competitor/category domains for Citation Gap
  const myDomains = (overview.sources || []).map((s: any) => ({
    domain: String(s.domain || ""),
    count: Number(s.answers || 1),
    channel: classifyCitationChannel(String(s.domain || ""), s.type, officialHost),
    sampleUrl: `https://${s.domain}`,
  }));

  const compDomains = hasComparableSources({ slug: competitorSlug })
    ? compOverview.sources.map((s: any) => ({
        domain: String(s.domain || ""),
        count: Number(s.answers || 1),
        channel: classifyCitationChannel(String(s.domain || ""), s.type),
        sampleUrl: `https://${s.domain}`,
      }))
    : [];

  const citationGaps = myDomains.length ? computeCitationGaps(myDomains, compDomains) : [];

  // Determine top citation channel for my brand
  const channelCounts = new Map<CitationChannel, number>();
  for (const d of myDomains) {
    channelCounts.set(d.channel, (channelCounts.get(d.channel) || 0) + d.count);
  }
  let topChannel: CitationChannel = "blog";
  let maxChCount = -1;
  for (const [ch, cnt] of channelCounts.entries()) {
    if (cnt > maxChCount) {
      maxChCount = cnt;
      topChannel = ch;
    }
  }

  const siteAudit = parseSiteAudit(overview.entity.site);
  const geoPrescriptions = generateGeoPrescriptions({
    brand: brandName,
    competitorBrand,
    engines,
    citationGaps,
    siteAudit,
  });

  const nationalRank = typeof bestCat.rank === "number" ? bestCat.rank : myRankingRow?.rank ?? null;
  const grade = computeGradeTier(nationalRank, avgMentionRate);
  const ciBandWidth =
    activeEngines.length > 0
      ? Number(
          (
            activeEngines.reduce((s, e) => s + (e.ciHigh - e.ciLow) / 2, 0) / activeEngines.length
          ).toFixed(1)
        )
      : 0;

  const comparable = activeEngines.filter((e) => e.significance !== "unranked");
  const solidCount = comparable.filter((e) => e.significance === "solid").length;
  const overallSignificance = comparable.length === 0
    ? "unranked"
    : solidCount > comparable.length / 2 ? "solid" : "margin";

  const deltaText =
    avgWeeklyDelta === null
      ? "최신 주차 측정 완료"
      : avgWeeklyDelta > 0
        ? `전주 대비 +${avgWeeklyDelta}계단 상승`
        : avgWeeklyDelta < 0
          ? `전주 대비 ${Math.abs(avgWeeklyDelta)}계단 하락`
          : "전주 대비 순위 유지";

  const coMentionsList = (overview.co_mentions || []).slice(0, 8).map((c: any) => ({
    id: String(c.id),
    slug: String(c.slug),
    name: String(c.name),
    count: Number(c.answers || 0),
  }));

  const topQuestionsList = (overview.questions || []).map((q: any) => ({
    slug: String(q.slug),
    text: String(q.text),
    mentions: (q.models || []).reduce((s: number, m: any) => s + Number(m.mentions || 0), 0),
    trials: (q.models || []).reduce((s: number, m: any) => s + Number(m.trials || 0), 0),
    meanRank: typeof q.mean_rank === "number" ? Number(q.mean_rank.toFixed(2)) : null,
  }));

  const allPlatforms = buildAllPlatformCoverage({ snap, overview, engines });
  const brandCategories = buildBrandCategoriesCoverage(overview, bestCat.key);
  const { brandSources, sourceTypeSummary } = buildBrandSourcesAndTypeSummary({
    snap,
    overview,
    engines,
    officialHost,
  });

  const decisionInsights = buildBrandDecisionInsights({
    brand: brandName,
    categoryName: bestCat.name_ko || bestCat.key,
    engines,
    coMentions: coMentionsList,
    nationalRank,
    grade,
    avgMentionRate,
    consensusScore,
    favoringEngine,
    weakestEngine,
    topQuestions: topQuestionsList,
    topSources: myDomains.map((d: { domain: string; count: number; channel: CitationChannel }) => ({
      domain: d.domain,
      count: d.count,
      channel: d.channel,
    })),
  });

  return {
    edition: overview.meta?.week_start || snap.latestWeek || "2026-12-20",
    methodologyVersion: overview.meta?.methodology_version || snap.methodologyVersion || "7.2",
    quotaMode,
    dataSourceNote: fromLiveApi
      ? "GenRank.com API v2 조회 또는 캐시"
      : "GenRank.com API v2 주간 스냅샷 (API 호출 0건 서빙)",
    entityId: String(overview.entity.id),
    slug,
    brand: brandName,
    categoryKey: bestCat.key,
    categoryName: bestCat.name_ko || bestCat.key,
    competitorBrand,
    competitorSlug,
    summary: {
      grade,
      nationalRank,
      weightedScore: Number((bestCat.score || 0).toFixed(1)),
      avgMentionRate,
      avgWeeklyDelta,
      consensusScore,
      favoringEngine,
      weakestEngine,
      overallSignificance,
      ciBandWidth,
      topChannel,
      uniqueDomainCount: myDomains.length,
      availableEngineCount: activeEngines.length,
    },
    siteAudit,
    engines,
    coMentions: coMentionsList,
    weeklyHistory,
    weeklyAttribution: {
      deltaRank: avgWeeklyDelta,
      // A single overview cannot establish which sources changed between weeks.
      addedDomains: [],
      droppedDomains: [],
      summaryText: `${deltaText} · 확인된 인용 도메인 ${myDomains.length}개`,
      trendCategoryName: matchingTrend?.category?.name_ko || bestCat.name_ko || bestCat.key,
    },
    citationGaps,
    geoPrescriptions,
    decisionInsights,
    topQuestions: topQuestionsList,
    allPlatforms,
    brandCategories,
    brandSources,
    sourceTypeSummary,
  };
}

// A snapshot refresh or live cache replacement supplies a new question object.
// Only reuse extraction results, never a user's selected district or live geocoding.
const extractedPlaces = new WeakMap<object, {
  industryKey: string | undefined;
  regionShortName: string;
  places: LocalRegionSummary["recommendedPlaces"];
}>();

function placesForQuestion(params: Parameters<typeof buildRecommendedPlaces>[0]) {
  const { qResult, industryKey, regionShortName } = params;
  if (!qResult?.responses?.length) return [];
  const cached = extractedPlaces.get(qResult);
  if (cached && cached.industryKey === industryKey && cached.regionShortName === regionShortName) {
    return cached.places;
  }
  const places = buildRecommendedPlaces(params);
  extractedPlaces.set(qResult, { industryKey, regionShortName, places });
  return places;
}

function parseRegionalQuestionResult(
  regionMeta: any,
  industryKey: string,
  industryName: string,
  qResult: any | null,
  includePlaces: boolean
): LocalRegionSummary {
  const geo = KOREA_REGION_GEO[regionMeta.slug] || {
    slug: regionMeta.slug,
    shortName: regionMeta.name_ko,
    province: regionMeta.name_ko,
    coords: [127.0, 37.5] as [number, number],
    isMetroArea: false,
  };

  const publishedLeaves = (regionMeta.leaves || []).filter((l: any) => l.published);
  const publishedLeafCount = publishedLeaves.length;
  const supportedKeySet = new Set<string>(LOCAL_INDUSTRIES.map((i) => i.key));
  const availableIndustryKeys = publishedLeaves
    .map((l: any) => String(l.key))
    .filter((k: string) => supportedKeySet.has(k));
  const isCurrentIndustryPublished = availableIndustryKeys.includes(industryKey);

  const topBrandsByEngine: LocalRegionSummary["topBrandsByEngine"] = {};
  const domainMap = new Map<string, { channel: CitationChannel; count: number; sampleUrl?: string }>();
  const channelCounts: Record<CitationChannel, number> = {
    official: 0,
    media: 0,
    blog: 0,
    community: 0,
    wiki: 0,
    commerce: 0,
  };

  const hasLiveDetail = Boolean(qResult?.responses?.length);
  let chatgptTop1 = hasLiveDetail ? "이번 주 미노출" : "아직 미측정";
  let naverTop1 = hasLiveDetail ? "이번 주 미노출" : "아직 미측정";
  let naverTabFallback: string | null = null;
  let isDisputed = false;
  let disputeScore = 0;

  if (hasLiveDetail) {
    const top1Set = new Set<string>();
    const responses: any[] = qResult.responses;

    // Map 4w cells for real Wilson CI per local brand
    const cellLookup = new Map<string, { trials: number; mentions: number }>();
    for (const c of qResult.cells_4w?.cells || []) {
      const eng = normalizeEngineId(c.model_id || "");
      if (!eng) continue;
      if (!(Number(c.trials) > 0)) continue;
      cellLookup.set(`${eng}:${c.entity_id}`, {
        trials: Number(c.trials),
        mentions: Number(c.mentions || 0),
      });
    }

    for (const resp of responses) {
      const eng = normalizeEngineId(resp.model_id || "");
      if (!eng) continue;

      const ranked = (resp.entities || []).slice(0, 4).map((e: any) => {
        const stat = cellLookup.get(`${eng}:${e.id}`);
        const wilson = stat
          ? computeWilsonCI(stat.mentions, stat.trials)
          : { rate: null, ciLow: null, ciHigh: null };
        return {
          brand: String(e.name),
          slug: String(e.slug),
          rank: Number(e.rank),
          mentionRate: wilson.rate,
          ciLow: wilson.ciLow,
          ciHigh: wilson.ciHigh,
        };
      });

      if (ranked.length > 0) {
        topBrandsByEngine[eng] = ranked;
        top1Set.add(ranked[0].brand);
        if (eng === "chatgpt") chatgptTop1 = ranked[0].brand;
        if (eng === "naver") naverTop1 = ranked[0].brand;
        if (eng === "naver_tab") naverTabFallback = ranked[0].brand;
      }

      for (const cit of resp.citations || []) {
        const dom = String(cit.domain || "").replace(/^www\./, "");
        if (!dom || dom === "genrank.com") continue;
        const ch = classifyCitationChannel(dom, cit.type);
        channelCounts[ch] += 1;
        const prev = domainMap.get(dom) || { channel: ch, count: 0, sampleUrl: cit.url };
        prev.count += 1;
        domainMap.set(dom, prev);
      }
    }

    if (naverTop1 === "이번 주 미노출" && naverTabFallback) {
      naverTop1 = naverTabFallback;
    }

    const totalEnginesWithWinner = Object.keys(topBrandsByEngine).length;
    isDisputed =
      (chatgptTop1 !== naverTop1 &&
        chatgptTop1 !== "이번 주 미노출" &&
        naverTop1 !== "이번 주 미노출") ||
      top1Set.size >= 2;
    disputeScore =
      totalEnginesWithWinner > 1
        ? Math.min(100, Math.round(((top1Set.size - 1) / (totalEnginesWithWinner - 1)) * 100))
        : 0;
  }

  const totalCitations = Object.values(channelCounts).reduce((a, b) => a + b, 0);
  const channelBreakdown = { ...channelCounts };
  if (totalCitations > 0) {
    for (const key of Object.keys(channelCounts) as CitationChannel[]) {
      channelBreakdown[key] = Math.round((channelCounts[key] / totalCitations) * 100);
    }
  }

  const topDomains = Array.from(domainMap.entries())
    .map(([domain, v]) => ({ domain, channel: v.channel, count: v.count, sampleUrl: v.sampleUrl }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const recommendedPlaces = includePlaces
    ? placesForQuestion({
        qResult,
        regionShortName: geo.shortName,
        industryKey,
        industryName,
        districtCenter: geo.coords,
        normalizeEngineId,
        computeWilsonCI,
      })
    : [];

  return {
    regionId: String(regionMeta.id),
    slug: String(regionMeta.slug),
    regionName: String(regionMeta.name_ko),
    shortName: geo.shortName,
    province: geo.province,
    level: String(regionMeta.level),
    aliases: regionMeta.aliases || [],
    coords: geo.coords,
    isMetroArea: geo.isMetroArea,
    publishedLeafCount,
    availableIndustryKeys,
    isCurrentIndustryPublished,
    industryKey,
    industryName,
    hasLiveDetail,
    chatgptTop1,
    naverTop1,
    isDisputed,
    disputeScore,
    sampleQuestion: qResult?.question?.text || `${geo.shortName} ${industryName} 추천해 줘`,
    questionSlug: qResult?.question?.slug,
    topBrandsByEngine,
    channelBreakdown,
    topDomains,
    recommendedPlaces,
    enrichmentProvider: "genrank_builtin",
  };
}

export function getLocalRegionsMap(industryKey?: string, selectedRegionSlug?: string) {
  return loadLocalRegionsMap(industryKey, selectedRegionSlug, true);
}

export type LocalMapView = Awaited<ReturnType<typeof getLocalMapView>>;

export async function getLocalMapView(
  industryKey?: string,
  selectedRegionSlug?: string,
  deferCoordinates = true
) {
  let pendingCoordinates = false;
  const onCacheMiss = deferCoordinates ? () => { pendingCoordinates = true; } : undefined;
  const data = await loadLocalRegionsMap(industryKey, selectedRegionSlug, false, onCacheMiss);
  return {
    ...data,
    pendingCoordinates,
    regions: data.regions.map((r) => ({
      slug: r.slug,
      shortName: r.shortName,
      province: r.province,
      coords: r.coords,
      isMetroArea: r.isMetroArea,
      publishedLeafCount: r.publishedLeafCount,
      isCurrentIndustryPublished: r.isCurrentIndustryPublished,
      industryName: r.industryName,
      hasLiveDetail: r.hasLiveDetail,
      chatgptTop1: r.chatgptTop1,
      naverTop1: r.naverTop1,
      isDisputed: r.isDisputed,
    })),
  };
}

async function loadLocalRegionsMap(
  industryKey = "services-health-dental",
  selectedRegionSlug = "seoul-gangnam",
  includeAllPlaces: boolean,
  onCacheMiss?: () => void
): Promise<{
  edition: string;
  quotaMode: QuotaStatus["mode"];
  industryKey: string;
  industryName: string;
  totalRegions: number;
  liveMeasuredCount: number;
  disputedCount: number;
  regions: LocalRegionSummary[];
  selectedRegion: LocalRegionSummary;
}> {
  const snap = loadSnapshot();
  const indMeta =
    LOCAL_INDUSTRIES.find((i) => i.key === industryKey) || LOCAL_INDUSTRIES[0];

  const activeRegionsRaw = (snap.regions?.regions || []).filter(
    (r: any) => (r.leaves || []).length > 0
  );

  // Set of GenRank slugs that have this specific industry published
  const publishedForIndustry = new Set<string>();
  for (const r of activeRegionsRaw) {
    if ((r.leaves || []).some((l: any) => l.key === indMeta.key && l.published)) {
      publishedForIndustry.add(String(r.slug));
    }
  }

  // Resolve strictly among GenRank's 75 supported active regions (graceful fallback to seoul-gangnam for unknown slugs)
  const requestedDistrict =
    getAdminDistrictBySlug(selectedRegionSlug) || getAdminDistrictBySlug("seoul-gangnam")!;

  const resolution = resolveGenRankSourceForAdminDistrict(
    requestedDistrict,
    publishedForIndustry
  );
  const effectiveSourceSlug =
    resolution.mode === "direct" ? requestedDistrict.genrankSlug : requestedDistrict.slug;

  let selectedLiveResult: any | null = null;
  if (resolution.mode === "direct") {
    if (
      indMeta.key === "services-health-dental" &&
      snap.regionalSamples?.[effectiveSourceSlug]?.result
    ) {
      selectedLiveResult = snap.regionalSamples[effectiveSourceSlug].result;
    } else {
      selectedLiveResult = await fetchGenRankJson<any>(
        `/questions/${encodeURIComponent(`${indMeta.key}--${effectiveSourceSlug}`)}/results?language=ko&region_id=${encodeURIComponent(effectiveSourceSlug)}`
      );
    }
  }

  const regions: LocalRegionSummary[] = activeRegionsRaw.map((r: any) => {
    let qRes: any | null = null;
    if (r.slug === effectiveSourceSlug && selectedLiveResult) {
      qRes = selectedLiveResult;
    } else if (
      indMeta.key === "services-health-dental" &&
      snap.regionalSamples?.[r.slug]?.result
    ) {
      qRes = snap.regionalSamples[r.slug].result;
    }
    return parseRegionalQuestionResult(
      r, indMeta.key, indMeta.name, qRes, includeAllPlaces || r.slug === effectiveSourceSlug
    );
  });

  const selectedRegionBase =
    regions.find((r) => r.slug === effectiveSourceSlug) ||
    regions.find((r) => r.hasLiveDetail) ||
    regions[0];

  const nearbyAvailableRegions = regions
    .filter((r) => r.slug !== selectedRegionBase?.slug && r.isCurrentIndustryPublished)
    .map((r) => ({
      slug: r.slug,
      shortName: r.shortName,
      province: r.province,
      distanceKm: Number(haversineDistanceKm(requestedDistrict.coords, r.coords).toFixed(1)),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 4);

  let selectedRegion = selectedRegionBase;

  if (resolution.mode === "direct" && selectedRegionBase?.recommendedPlaces?.length) {
    const ncpRes = await enrichPlacesWithNcpGeocode({
      regionSlug: selectedRegionBase.slug,
      province: selectedRegionBase.province,
      regionName: selectedRegionBase.regionName,
      regionShortName: selectedRegionBase.shortName,
      districtCenter: selectedRegionBase.coords,
      places: selectedRegionBase.recommendedPlaces,
      onCacheMiss,
    });

    let workingPlaces = ncpRes.places;
    let provider: LocalRegionSummary["enrichmentProvider"] = ncpRes.anyGeocoded
      ? "ncp_maps"
      : "genrank_builtin";

    // Optional Naver Local Search or Kakao Local fallback for top non-exact places when configured
    const needsFallback = workingPlaces.slice(0, 15).some((p) => p.coordAccuracy !== "exact");
    if (needsFallback && onCacheMiss && (hasNaverLocalApiKey() || hasKakaoLocalApiKey())) {
      onCacheMiss();
    } else if (needsFallback && hasNaverLocalApiKey()) {
      const remaining = workingPlaces.slice(0, 15).filter((p) => p.coordAccuracy !== "exact");
      const naverRes = await enrichPlacesWithNaverLocal(selectedRegionBase.shortName, remaining);
      const byId = new Map(naverRes.places.map((p) => [p.id, p]));
      workingPlaces = workingPlaces.map((p) => byId.get(p.id) || p);
      if (naverRes.provider === "naver_local" && provider === "genrank_builtin") {
        provider = "naver_local";
      }
    } else if (needsFallback) {
      const remaining = workingPlaces.slice(0, 15).filter((p) => p.coordAccuracy !== "exact");
      const kakaoRes = await enrichPlacesWithKakaoLocal(selectedRegionBase.shortName, remaining);
      const byId = new Map(kakaoRes.places.map((p) => [p.id, p]));
      workingPlaces = workingPlaces.map((p) => byId.get(p.id) || p);
      if (kakaoRes.provider === "kakao_local" && provider === "genrank_builtin") {
        provider = "kakao_local";
      }
    }

    let adjacentRecommendation: LocalRegionSummary["adjacentRecommendation"] = null;
    if (workingPlaces.length < 12) {
      const nearestNeighbor = regions
        .filter((r) => r.slug !== selectedRegionBase.slug && r.isCurrentIndustryPublished)
        .map((r) => ({
          region: r,
          distanceKm: Number(haversineDistanceKm(selectedRegionBase.coords, r.coords).toFixed(1)),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm)[0];

      if (nearestNeighbor) {
        const adjQRes: any | null =
          indMeta.key === "services-health-dental" &&
          snap.regionalSamples?.[nearestNeighbor.region.slug]?.result
            ? snap.regionalSamples[nearestNeighbor.region.slug].result
            : null;
        if (adjQRes?.responses?.length) {
          const adjBuilt = placesForQuestion({
            qResult: adjQRes,
            regionShortName: nearestNeighbor.region.shortName,
            industryKey: indMeta.key,
            industryName: indMeta.name,
            districtCenter: nearestNeighbor.region.coords,
            normalizeEngineId,
            computeWilsonCI,
          }).slice(0, 6);
          adjacentRecommendation = {
            regionSlug: nearestNeighbor.region.slug,
            regionShortName: nearestNeighbor.region.shortName,
            distanceKm: nearestNeighbor.distanceKm,
            places: adjBuilt,
          };
        }
      }
    }

    selectedRegion = {
      ...selectedRegionBase,
      recommendedPlaces: workingPlaces,
      totalExtractedPlacesCount: workingPlaces.length,
      enrichmentProvider: provider,
      nearbyAvailableRegions,
      adjacentRecommendation,
      requestedAdmin: {
        slug: requestedDistrict.slug,
        provinceCode: requestedDistrict.provinceCode,
        provinceName: requestedDistrict.provinceName,
        name: requestedDistrict.name,
        displayName: requestedDistrict.displayName,
        commercialDistricts: requestedDistrict.commercialDistricts || [],
        coords: requestedDistrict.coords,
        coverageMode: "direct",
        sourceRegionSlug: effectiveSourceSlug,
        sourceRegionShortName: requestedDistrict.displayName,
        distanceKm: 0,
        matchedLocalCount: workingPlaces.length,
      },
    };
  } else if (selectedRegionBase) {
    selectedRegion = {
      ...selectedRegionBase,
      coords: requestedDistrict.coords,
      recommendedPlaces: [],
      totalExtractedPlacesCount: 0,
      nearbyAvailableRegions,
      requestedAdmin: {
        slug: requestedDistrict.slug,
        provinceCode: requestedDistrict.provinceCode,
        provinceName: requestedDistrict.provinceName,
        name: requestedDistrict.name,
        displayName: requestedDistrict.displayName,
        commercialDistricts: requestedDistrict.commercialDistricts || [],
        coords: requestedDistrict.coords,
        coverageMode: resolution.mode,
        sourceRegionSlug: resolution.sourceGenrankSlug,
        sourceRegionShortName: resolution.sourceLabel,
        distanceKm: resolution.distanceKm,
        matchedLocalCount: 0,
      },
    };
  }

  const liveMeasuredCount = regions.filter((r) => r.hasLiveDetail).length;
  const disputedCount = regions.filter((r) => r.isDisputed).length;

  return {
    edition: selectedLiveResult?.week_start || snap.latestWeek || "2026-12-20",
    quotaMode: getQuotaStatus().mode,
    industryKey: indMeta.key,
    industryName: indMeta.name,
    totalRegions: regions.length,
    liveMeasuredCount,
    disputedCount,
    regions,
    selectedRegion,
  };
}

export async function getHomeDashboardData() {
  const snap = loadSnapshot();
  const quota = getQuotaStatus();
  const featured = getFeaturedBrandsList();

  // Real index-wide top sources from /sources
  const topSourceDomains = (snap.sources?.domains || [])
    .filter((d: any) => d.domain !== "genrank.com")
    .slice(0, 8)
    .map((d: any) => ({
      domain: String(d.domain),
      channel: classifyCitationChannel(String(d.domain), d.type),
      responses: Number(d.responses || 0),
    }));

  // Movers & high-divergence ticker from real category rankings & overviews
  const tickerItems: Array<{
    slug: string;
    brand: string;
    category: string;
    rank: number;
    delta: number | null;
    tag: string;
  }> = [];

  for (const [catKey, cData] of Object.entries(snap.categoryData || {})) {
    const catName = cData.rankings?.category?.name_ko || catKey;
    for (const r of (cData.rankings?.rankings || []).slice(0, 5)) {
      const delta = typeof r.previous_rank === "number" ? r.previous_rank - r.rank : null;
      tickerItems.push({
        slug: r.slug,
        brand: r.name,
        category: catName,
        rank: r.rank,
        delta,
        tag: delta && delta > 0 ? `▲ ${delta} 급등` : delta && delta < 0 ? `▼ ${Math.abs(delta)} 하락` : `#${r.rank} 선두`,
      });
    }
  }

  const activeRegionsCount = (snap.regions?.regions || []).filter(
    (r: any) => (r.leaves || []).length > 0
  ).length;
  const totalQuestionsRun = snap.runs?.runs?.[0]?.questions_total ?? 0;
  const totalCategories = snap.categories?.total ?? 0;
  const example = snap.regionalSamples?.["seoul-gangnam"]?.result;
  const firstChoices: string[] = (example?.responses ?? [])
    .map((response: { entities?: { rank?: number; name?: string }[] }) =>
      response.entities?.find((entity) => entity.rank === 1)?.name
    )
    .filter(Boolean);

  return {
    quota,
    stats: {
      activeEngines: snap.models?.models?.length ?? 0,
      activeRegions: activeRegionsCount,
      totalCategories,
      weeklyQuestions: totalQuestionsRun,
      latestEdition: snap.latestWeek || "2026-12-20",
      methodologyVersion: snap.methodologyVersion || "7.2",
    },
    featuredBrands: featured,
    tickerItems: tickerItems.slice(0, 12),
    topSourceDomains,
    showcaseQuestion: {
      slug: example?.question?.slug ?? "services-health-dental--seoul-gangnam",
      text: example?.question?.text ?? "강남 치과 추천해 줘",
      summary: firstChoices.length
        ? `${firstChoices.length}개 AI가 1위로 꼽은 곳은 ${new Set(firstChoices).size}곳`
        : "지도에서 추천 결과 확인하기",
    },
  };
}
