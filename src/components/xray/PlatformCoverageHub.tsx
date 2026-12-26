"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Database,
  ExternalLink,
  FolderKanban,
  Globe,
  HelpCircle,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type {
  AiEngineId,
  BrandCategoryCoverageItem,
  BrandSourceCoverageItem,
  BrandXRayResponse,
  GenRankSourceType,
  GenRankSupportCatalog,
  PlatformCoverageItem,
} from "@/domain/types";
import { GENRANK_SOURCE_TYPE_META, GENRANK_SOURCE_TYPES } from "@/domain/types";
import { Button, Card, ChannelBadge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type CoverageMainTab = "platforms" | "sources" | "brand_categories" | "catalog";

type PlatformFilter =
  | "all"
  | "active"
  | "measured"
  | "recommended"
  | "llm_api"
  | "search_serp"
  | "archived";

type PlatformSort = "rate_desc" | "rank_asc" | "mentions_desc" | "weight_desc" | "name_asc";
type SourceSort = "answers_desc" | "questions_desc" | "surfaces_desc" | "domain_asc";
type BrandCatFilter = "all" | "L1" | "L2" | "L3" | "top10" | "questions";
type BrandCatSort = "rank_asc" | "score_desc" | "name_asc";
type QuestionSort = "rate_desc" | "mentions_desc" | "rank_asc";
type CatalogSort = "brands_desc" | "questions_desc" | "name_asc";

const PAGE_STEP = 12;

export interface PlatformCoverageHubProps {
  data: BrandXRayResponse;
  supportCatalog: GenRankSupportCatalog;
  initialTab?: CoverageMainTab;
  onInspectEngine: (engineId: AiEngineId) => void;
  onSelectBrand: (brandSlug: string, categoryKey?: string) => void;
  onSelectBrandCategory: (categoryKey: string) => void;
}

export function PlatformCoverageHub({
  data,
  supportCatalog,
  initialTab = "platforms",
  onInspectEngine,
  onSelectBrand,
  onSelectBrandCategory,
}: PlatformCoverageHubProps) {
  const [mainTab, setMainTab] = useState<CoverageMainTab>(initialTab);

  // Tab 1: Platforms state
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [platformSearch, setPlatformSearch] = useState("");
  const [platformSort, setPlatformSort] = useState<PlatformSort>("rate_desc");
  const [expandedVersionsId, setExpandedVersionsId] = useState<string | null>(null);

  // Tab 2: Data Sources state
  const [sourceScope, setSourceScope] = useState<"brand" | "global_index">("brand");
  const [sourceTypeFilter, setSourceTypeFilter] = useState<GenRankSourceType | "all">("all");
  const [sourceSearch, setSourceSearch] = useState("");
  const [sourceSort, setSourceSort] = useState<SourceSort>("answers_desc");
  const [sourceVisibleCount, setSourceVisibleCount] = useState(PAGE_STEP);

  // Tab 3: Brand Categories & Questions state
  const [brandCatFilter, setBrandCatFilter] = useState<BrandCatFilter>("all");
  const [brandCatSearch, setBrandCatSearch] = useState("");
  const [brandCatSort, setBrandCatSort] = useState<BrandCatSort>("rank_asc");
  const [questionSort, setQuestionSort] = useState<QuestionSort>("rate_desc");
  const [brandCatVisibleCount, setBrandCatVisibleCount] = useState(PAGE_STEP);

  // Tab 4: GenRank Full Category Directory state
  const [catalogL1Filter, setCatalogL1Filter] = useState<string>("all");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogSort, setCatalogSort] = useState<CatalogSort>("brands_desc");
  const [catalogVisibleCount, setCatalogVisibleCount] = useState(PAGE_STEP);

  // Computed KPI summaries
  const platformStats = useMemo(() => {
    const all = data.allPlatforms || [];
    const active = all.filter((p) => p.status === "active");
    const recent = all.filter((p) => p.status === "recent_4w");
    const archived = all.filter((p) => p.status === "archived");
    const measured = all.filter((p) => p.trials > 0);
    const recommended = all.filter((p) => p.recommended === "recommended");
    const apiCount = all.filter((p) => p.platformType === "llm_api").length;
    const serpCount = all.filter((p) => p.platformType === "search_serp").length;
    return {
      total: all.length,
      activeCount: active.length,
      recentCount: recent.length,
      archivedCount: archived.length,
      measuredCount: measured.length,
      recommendedCount: recommended.length,
      apiCount,
      serpCount,
    };
  }, [data.allPlatforms]);

  const brandCatStats = useMemo(() => {
    const cats = data.brandCategories || [];
    return {
      total: cats.length,
      l1: cats.filter((c) => c.level === 1).length,
      l2: cats.filter((c) => c.level === 2).length,
      l3: cats.filter((c) => c.level === 3).length,
      top10: cats.filter((c) => c.rank !== null && c.rank <= 10).length,
      questions: (data.topQuestions || []).length,
    };
  }, [data.brandCategories, data.topQuestions]);

  // Tab 1 filtered & sorted platforms
  const filteredPlatforms = useMemo(() => {
    const q = platformSearch.trim().toLowerCase();
    const list = (data.allPlatforms || []).filter((item) => {
      if (platformFilter === "active" && item.status !== "active") return false;
      if (platformFilter === "measured" && item.trials === 0) return false;
      if (platformFilter === "recommended" && item.recommended !== "recommended") return false;
      if (platformFilter === "llm_api" && item.platformType !== "llm_api") return false;
      if (platformFilter === "search_serp" && item.platformType !== "search_serp") return false;
      if (platformFilter === "archived" && item.status !== "archived") return false;

      if (q) {
        const hay = [
          item.name,
          item.modelVersion,
          item.provider,
          item.modelId,
          ...item.legacyVersions.map((v) => `${v.name} ${v.modelId}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const statusWeight = (s: PlatformCoverageItem["status"]) =>
      s === "active" ? 0 : s === "recent_4w" ? 1 : 2;

    return [...list].sort((a, b) => {
      switch (platformSort) {
        case "rank_asc": {
          const ra = a.meanRank ?? a.rank ?? 9999;
          const rb = b.meanRank ?? b.rank ?? 9999;
          return ra - rb || (b.mentionRate ?? -1) - (a.mentionRate ?? -1);
        }
        case "mentions_desc":
          return b.mentions - a.mentions || (b.mentionRate ?? -1) - (a.mentionRate ?? -1);
        case "weight_desc":
          return b.weight - a.weight || statusWeight(a.status) - statusWeight(b.status) || (b.mentionRate ?? -1) - (a.mentionRate ?? -1);
        case "name_asc":
          return a.name.localeCompare(b.name, "ko");
        case "rate_desc":
        default:
          return (
            statusWeight(a.status) - statusWeight(b.status) ||
            (b.mentionRate ?? -1) - (a.mentionRate ?? -1) ||
            (a.meanRank ?? 999) - (b.meanRank ?? 999)
          );
      }
    });
  }, [data.allPlatforms, platformFilter, platformSearch, platformSort]);

  // Tab 2 filtered & sorted sources
  const activeSourcePool: BrandSourceCoverageItem[] = useMemo(
    () => (sourceScope === "brand" ? data.brandSources || [] : supportCatalog.globalTopDomains || []),
    [sourceScope, data.brandSources, supportCatalog.globalTopDomains]
  );

  const maxSourceAnswers = useMemo(
    () => Math.max(1, ...activeSourcePool.map((s) => s.answers)),
    [activeSourcePool]
  );

  const filteredSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    const list = activeSourcePool.filter((item) => {
      if (sourceTypeFilter !== "all" && item.rawType !== sourceTypeFilter) return false;
      if (q) {
        const hay = `${item.domain} ${item.displayDomain} ${GENRANK_SOURCE_TYPE_META[item.rawType].label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sourceSort) {
        case "questions_desc":
          return b.questions - a.questions || b.answers - a.answers;
        case "surfaces_desc":
          return b.surfaces - a.surfaces || b.answers - a.answers;
        case "domain_asc":
          return a.displayDomain.localeCompare(b.displayDomain, "ko");
        case "answers_desc":
        default:
          return b.answers - a.answers || b.surfaces - a.surfaces;
      }
    });
  }, [activeSourcePool, sourceTypeFilter, sourceSearch, sourceSort]);

  // Tab 3 filtered & sorted brand categories or questions
  const maxBrandCatScore = useMemo(
    () => Math.max(1, ...(data.brandCategories || []).map((c) => c.score)),
    [data.brandCategories]
  );

  const filteredBrandCategories = useMemo(() => {
    const q = brandCatSearch.trim().toLowerCase();
    const list = (data.brandCategories || []).filter((item) => {
      if (brandCatFilter === "L1" && item.level !== 1) return false;
      if (brandCatFilter === "L2" && item.level !== 2) return false;
      if (brandCatFilter === "L3" && item.level !== 3) return false;
      if (brandCatFilter === "top10" && (item.rank === null || item.rank > 10)) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.key.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (brandCatSort) {
        case "score_desc":
          return b.score - a.score || (a.rank ?? 9999) - (b.rank ?? 9999);
        case "name_asc":
          return a.name.localeCompare(b.name, "ko");
        case "rank_asc":
        default:
          return (a.rank ?? 9999) - (b.rank ?? 9999) || b.score - a.score;
      }
    });
  }, [data.brandCategories, brandCatFilter, brandCatSearch, brandCatSort]);

  const filteredQuestions = useMemo(() => {
    const q = brandCatSearch.trim().toLowerCase();
    const list = (data.topQuestions || [])
      .map((item) => ({
        ...item,
        rate: item.trials > 0 ? Number(((item.mentions / item.trials) * 100).toFixed(1)) : 0,
      }))
      .filter((item) => !q || item.text.toLowerCase().includes(q));

    return [...list].sort((a, b) => {
      switch (questionSort) {
        case "mentions_desc":
          return b.mentions - a.mentions || b.rate - a.rate;
        case "rank_asc":
          return (a.meanRank ?? 999) - (b.meanRank ?? 999) || b.rate - a.rate;
        case "rate_desc":
        default:
          return b.rate - a.rate || b.mentions - a.mentions;
      }
    });
  }, [data.topQuestions, brandCatSearch, questionSort]);

  // Tab 4 filtered & sorted GenRank full category directory
  const allCatalogCategories = useMemo(
    () => [...supportCatalog.l1Categories, ...supportCatalog.l2Categories],
    [supportCatalog.l1Categories, supportCatalog.l2Categories]
  );

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list = allCatalogCategories.filter((cat) => {
      if (catalogL1Filter !== "all") {
        const matchesGroup = cat.key === catalogL1Filter || cat.parentKey === catalogL1Filter;
        if (!matchesGroup) return false;
      }
      if (q) {
        const hay = [
          cat.nameKo,
          cat.nameEn,
          cat.key,
          cat.parentName || "",
          ...cat.leaders.map((l) => l.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (catalogSort) {
        case "questions_desc":
          return b.questions - a.questions || b.brands - a.brands;
        case "name_asc":
          return a.nameKo.localeCompare(b.nameKo, "ko");
        case "brands_desc":
        default:
          return b.brands - a.brands || b.questions - a.questions;
      }
    });
  }, [allCatalogCategories, catalogL1Filter, catalogSearch, catalogSort]);

  return (
    <section
      id="xray-full-coverage"
      aria-label="GenRank 전체 지원 플랫폼, 데이터 출처 및 카테고리 분석 허브"
      className="space-y-4"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-2">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EDF1FF] border border-[#C4D2FF] text-[11px] font-extrabold text-[#0038FF]">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>GENRANK FULL COVERAGE · 전체 지원 범위</span>
          </div>
          <h2 className="text-lg sm:text-[22px] font-black font-display text-[#111111] tracking-[-0.03em]">
            지원 플랫폼 · 데이터 출처 · 카테고리 전체 현황
          </h2>
          <p className="text-xs sm:text-[13px] text-[#52525B] font-medium">
            GenRank가 지원하는{" "}
            <strong className="text-[#111111]">
              전체 {platformStats.total}개 AI 플랫폼({supportCatalog.totalModelsTracked}개 모델)
            </strong>
            ,{" "}
            <strong className="text-[#111111]">{GENRANK_SOURCE_TYPES.length}개 데이터 출처 유형</strong>
            ,{" "}
            <strong className="text-[#111111]">
              {data.brand} 측정 분야 {brandCatStats.total}개
            </strong>{" "}
            및{" "}
            <strong className="text-[#111111]">
              {supportCatalog.l1Categories.length}개 대분류({supportCatalog.loadedCategoriesCount}개 분야)
            </strong>
            를 누락 없이 한눈에 탐색하세요.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#D9DEE8] text-[11px] font-bold text-[#3F4450] self-start md:self-auto shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#0038FF]" aria-hidden="true" />
          <span>
            {supportCatalog.edition} 에디션 · v{supportCatalog.methodologyVersion}
          </span>
        </span>
      </div>

      {/* 4 Interactive Coverage KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              tab: "platforms" as const,
              icon: Cpu,
              label: "지원 AI 플랫폼",
              value: `${platformStats.total}개`,
              badge: `추천 ${platformStats.recommendedCount}/${platformStats.measuredCount}`,
              badgeTone: "blue" as const,
              sub: `활성 ${platformStats.activeCount} · 4주실측 +${platformStats.recentCount} · 이력 ${platformStats.archivedCount}`,
            },
            {
              tab: "sources" as const,
              icon: Database,
              label: "데이터 출처 유형",
              value: `${GENRANK_SOURCE_TYPES.length}개 유형`,
              badge: `인용 도메인 ${data.brandSources.length}곳`,
              badgeTone: "orange" as const,
              sub: `전체 상위 ${supportCatalog.globalTopDomains.length}개 플랫폼 포함`,
            },
            {
              tab: "brand_categories" as const,
              icon: Award,
              label: `${data.brand} 측정 분야`,
              value: `${brandCatStats.total}개 분야`,
              badge: `TOP 10 · ${brandCatStats.top10}개`,
              badgeTone: "blue" as const,
              sub: `핵심 추천 질문 ${brandCatStats.questions}개 실측 포함`,
            },
            {
              tab: "catalog" as const,
              icon: FolderKanban,
              label: "GenRank 지원 카테고리",
              value: `${supportCatalog.loadedCategoriesCount}개 분야`,
              badge: `${supportCatalog.l1Categories.length}개 대분류`,
              badgeTone: "orange" as const,
              sub: `전체 ${supportCatalog.totalCategoriesInIndex.toLocaleString()}개 지수 · ${supportCatalog.activeRegionsCount}개 지역`,
            },
          ] as const
        ).map((card) => {
          const Icon = card.icon;
          const isActive = mainTab === card.tab;
          return (
            <button
              key={card.tab}
              type="button"
              onClick={() => setMainTab(card.tab)}
              aria-pressed={isActive}
              className={cn(
                "text-left p-3.5 sm:p-4 rounded-[16px] border-[1.5px] transition-all cursor-pointer flex flex-col justify-between gap-2 min-w-0 overflow-hidden",
                isActive
                  ? "bg-gradient-to-br from-white to-[#F2F6FF] border-[#0038FF] shadow-[0_8px_22px_-12px_rgba(0,56,255,0.34)] ring-1 ring-[#0038FF]/20"
                  : "bg-white border-[#E2E5EE] hover:border-[#B8C9FF] hover:bg-[#FAFBFD]"
              )}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Icon
                  className={cn("w-3.5 h-3.5 shrink-0", isActive ? "text-[#0038FF]" : "text-[#5C6370]")}
                  aria-hidden="true"
                />
                <span className="text-[11.5px] sm:text-xs font-extrabold text-[#52525B] truncate">
                  {card.label}
                </span>
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={cn(
                      "text-xl sm:text-2xl font-black font-display tabular-nums leading-tight",
                      isActive ? "text-[#0038FF]" : "text-[#111111]"
                    )}
                  >
                    {card.value}
                  </span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-mono-code font-extrabold whitespace-nowrap shrink-0 tabular-nums",
                      card.badgeTone === "blue"
                        ? "bg-[#EDF1FF] text-[#0038FF]"
                        : "bg-[#FFF0EA] text-[#FF4D00]"
                    )}
                  >
                    {card.badge}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#5C6370] truncate">
                  {card.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Tabbed Workspace Card */}
      <Card className="overflow-hidden">
        {/* Top Segmented Tab Strip */}
        <div
          role="tablist"
          aria-label="전체 지원 범위 보기 전환"
          className="px-4 sm:px-5 pt-4 pb-3 bg-[#FAF9F6] border-b border-[#E6E8EF] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1.5 p-1 rounded-[12px] bg-[#ECEEF4]/85 border border-[#D9DEE8]">
            {(
              [
                {
                  id: "platforms",
                  label: "AI 플랫폼 전체",
                  icon: Cpu,
                  count: platformStats.total,
                },
                {
                  id: "sources",
                  label: "데이터 출처 전체",
                  icon: Database,
                  count: GENRANK_SOURCE_TYPES.length,
                },
                {
                  id: "brand_categories",
                  label: "브랜드 측정 분야 · 질문",
                  icon: Award,
                  count: brandCatStats.total + brandCatStats.questions,
                },
                {
                  id: "catalog",
                  label: "전체 카테고리 탐색",
                  icon: Layers,
                  count: supportCatalog.loadedCategoriesCount,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = mainTab === t.id;
              return (
                <button
                  key={t.id}
                  id={`coverage-tab-${t.id}`}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  aria-controls={`coverage-panel-${t.id}`}
                  onClick={() => setMainTab(t.id)}
                  className={cn(
                    "inline-flex items-center justify-center sm:justify-start gap-1.5 h-9 px-2.5 sm:px-3 rounded-[9px] text-[11.5px] sm:text-xs font-extrabold transition-all cursor-pointer min-w-0",
                    active
                      ? "bg-white text-[#0038FF] shadow-[0_2px_8px_-2px_rgba(17,17,17,0.14)] ring-1 ring-[#C4D2FF]"
                      : "text-[#52525B] hover:text-[#111111] hover:bg-white/60"
                  )}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.label}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-mono-code font-black tabular-nums shrink-0",
                      active ? "bg-[#EDF1FF] text-[#0038FF]" : "bg-white text-[#52525B]"
                    )}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-semibold text-[#5C6370]">
            {mainTab === "platforms" && "카드를 클릭해 실제 AI 답변 근거로 바로 이동할 수 있습니다."}
            {mainTab === "sources" && "유형 카드를 눌러 원하는 출처 채널만 필터링해 보세요."}
            {mainTab === "brand_categories" && "분야 카드를 눌러 해당 카테고리 기준으로 분석을 전환하세요."}
            {mainTab === "catalog" && "대표 브랜드를 클릭하면 즉시 AI 추천 분석 리포트가 열립니다."}
          </div>
        </div>

        {/* ============================================================ */}
        {/* TAB 1: ALL SUPPORTED AI PLATFORMS (14 Platforms / 32 Models) */}
        {/* ============================================================ */}
        {mainTab === "platforms" && (
          <div
            id="coverage-panel-platforms"
            role="tabpanel"
            aria-labelledby="coverage-tab-platforms"
            className="p-4 sm:p-5 space-y-4"
          >
            {/* Filter Pills + Search + Sort Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `전체 (${platformStats.total})` },
                    { id: "active", label: `주간 활성 (${platformStats.activeCount})` },
                    { id: "measured", label: `4주 실측 (${platformStats.measuredCount})` },
                    { id: "recommended", label: `추천됨 (${platformStats.recommendedCount})` },
                    { id: "llm_api", label: `대화형 AI (${platformStats.apiCount})` },
                    { id: "search_serp", label: `검색 AI (${platformStats.serpCount})` },
                    { id: "archived", label: `지원 이력 (${platformStats.archivedCount})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setPlatformFilter(pill.id)}
                    className={cn(
                      "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap border",
                      platformFilter === pill.id
                        ? "bg-[#111111] text-white border-[#111111]"
                        : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none min-w-[190px]">
                  <Search
                    className="w-3.5 h-3.5 text-[#5C6370] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={platformSearch}
                    onChange={(e) => setPlatformSearch(e.target.value)}
                    placeholder="플랫폼·모델·개발사 검색..."
                    aria-label="지원 AI 플랫폼 검색"
                    className="w-full sm:w-[210px] h-9 pl-8 pr-7 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] text-xs font-semibold text-[#111111] placeholder:text-[#7C8391]"
                  />
                  {platformSearch && (
                    <button
                      type="button"
                      onClick={() => setPlatformSearch("")}
                      aria-label="검색어 지우기"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5C6370] hover:text-[#111111] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2]">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#5C6370] shrink-0" aria-hidden="true" />
                  <select
                    aria-label="AI 플랫폼 정렬 기준"
                    value={platformSort}
                    onChange={(e) => setPlatformSort(e.target.value as PlatformSort)}
                    className="bg-transparent text-xs font-bold text-[#111111] outline-none cursor-pointer"
                  >
                    <option value="rate_desc">추천률 높은 순</option>
                    <option value="rank_asc">순위 높은 순</option>
                    <option value="mentions_desc">언급 빈도 순</option>
                    <option value="weight_desc">지수 가중치 순</option>
                    <option value="name_asc">플랫폼 이름 순</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Platform Card Grid */}
            {filteredPlatforms.length === 0 ? (
              <FilterEmptyNotice
                message="검색 조건과 일치하는 AI 플랫폼이 없습니다."
                onReset={() => {
                  setPlatformFilter("all");
                  setPlatformSearch("");
                }}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {filteredPlatforms.map((platform) => (
                  <PlatformMetricCard
                    key={platform.id}
                    platform={platform}
                    expanded={expandedVersionsId === platform.id}
                    onToggleVersions={() =>
                      setExpandedVersionsId((prev) =>
                        prev === platform.id ? null : platform.id
                      )
                    }
                    onInspectEngine={onInspectEngine}
                  />
                ))}
              </div>
            )}

            {/* Legend / Transparency Footer */}
            <div className="pt-2 border-t border-[#ECEEF4] flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#5C6370]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0038FF]" />
                  <strong className="text-[#111111]">주간 활성 (6종)</strong>: 현행 v{supportCatalog.methodologyVersion} 가중 지수 반영
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#FF4D00]" />
                  <strong className="text-[#111111]">4주 실측 (+2종)</strong>: 최근 4주 누적 측정 데이터 포함
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
                  <strong className="text-[#111111]">지원 이력 (6종)</strong>: GenRank 누적 추적 플랫폼
                </span>
              </div>
              <span className="font-mono-code font-semibold tabular-nums">
                표시 중 {filteredPlatforms.length} / {platformStats.total}개 플랫폼
              </span>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: ALL 9 DATA SOURCE TYPES + CITED DOMAINS               */}
        {/* ============================================================ */}
        {mainTab === "sources" && (
          <div
            id="coverage-panel-sources"
            role="tabpanel"
            aria-labelledby="coverage-tab-sources"
            className="p-4 sm:p-5 space-y-4"
          >
            {/* All 9 GenRank Source Types Summary Cards (Interactive Filters) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#111111]">
                  GenRank 전체 9개 데이터 출처 유형 (클릭하여 필터링)
                </span>
                {sourceTypeFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSourceTypeFilter("all")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0038FF] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    전체 유형 보기
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {/* 'All' Reset Card */}
                <button
                  type="button"
                  onClick={() => {
                    setSourceTypeFilter("all");
                    setSourceVisibleCount(PAGE_STEP);
                  }}
                  aria-pressed={sourceTypeFilter === "all"}
                  className={cn(
                    "p-3 rounded-[13px] border-[1.5px] text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5",
                    sourceTypeFilter === "all"
                      ? "bg-[#EDF1FF] border-[#0038FF] shadow-xs"
                      : "bg-[#FAF9F6] border-[#E2E5EE] hover:border-[#B8C9FF]"
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-[#111111]">전체 출처 유형</span>
                    <span className="font-mono-code text-[10px] font-black px-1.5 py-0.5 rounded-full bg-white text-[#0038FF] border border-[#C4D2FF]">
                      9종
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#52525B] tabular-nums">
                    {data.brand} 인용 {data.brandSources.length}곳
                  </div>
                  <div className="text-[10px] text-[#5C6370]">
                    전체 인덱스 비중 100%
                  </div>
                </button>

                {/* All 9 GenRank Raw Source Type Cards */}
                {data.sourceTypeSummary.map((st) => {
                  const meta = GENRANK_SOURCE_TYPE_META[st.type];
                  const active = sourceTypeFilter === st.type;
                  const hasBrandHit = st.brandMentionCount > 0;
                  return (
                    <button
                      key={st.type}
                      type="button"
                      onClick={() => {
                        setSourceTypeFilter(active ? "all" : st.type);
                        setSourceVisibleCount(PAGE_STEP);
                      }}
                      aria-pressed={active}
                      className={cn(
                        "p-3 rounded-[13px] border-[1.5px] text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 min-w-0 overflow-hidden",
                        active
                          ? "bg-white border-[#0038FF] ring-2 ring-[#EDF1FF]"
                          : "bg-white border-[#E2E5EE] hover:border-[#B8C9FF]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#111111] min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: meta.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{meta.shortLabel}</span>
                        </span>
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded-full text-[10px] font-mono-code font-extrabold tabular-nums shrink-0",
                            hasBrandHit
                              ? "bg-[#EDF1FF] text-[#0038FF]"
                              : "bg-[#F3F4F6] text-[#64748B]"
                          )}
                        >
                          {hasBrandHit ? `${st.brandMentionCount}회` : "미인용"}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] text-[#5C6370] tabular-nums">
                          <span>국내 AI 비중</span>
                          <span className="font-mono-code font-bold text-[#111111]">
                            {st.indexShare}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, st.indexShare * 2.5))}%`,
                              backgroundColor: meta.color,
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scope Toggle + Search + Sort */}
            <div className="pt-2 border-t border-[#ECEEF4] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[#FAF9F6] border border-[#E2E5EE] self-start">
                <button
                  type="button"
                  onClick={() => {
                    setSourceScope("brand");
                    setSourceVisibleCount(PAGE_STEP);
                  }}
                  className={cn(
                    "h-8 px-3 rounded-[8px] text-xs font-extrabold cursor-pointer transition-colors",
                    sourceScope === "brand"
                      ? "bg-[#0038FF] text-white"
                      : "text-[#52525B] hover:text-[#111111]"
                  )}
                >
                  {data.brand} 인용 출처 ({data.brandSources.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceScope("global_index");
                    setSourceVisibleCount(PAGE_STEP);
                  }}
                  className={cn(
                    "h-8 px-3 rounded-[8px] text-xs font-extrabold cursor-pointer transition-colors",
                    sourceScope === "global_index"
                      ? "bg-[#FF4D00] text-white"
                      : "text-[#52525B] hover:text-[#111111]"
                  )}
                >
                  GenRank 한국 TOP 출처 ({supportCatalog.globalTopDomains.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none min-w-[180px]">
                  <Search
                    className="w-3.5 h-3.5 text-[#5C6370] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={sourceSearch}
                    onChange={(e) => setSourceSearch(e.target.value)}
                    placeholder="도메인 또는 출처 유형 검색..."
                    aria-label="데이터 출처 도메인 검색"
                    className="w-full sm:w-[210px] h-9 pl-8 pr-7 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] text-xs font-semibold text-[#111111] placeholder:text-[#7C8391]"
                  />
                  {sourceSearch && (
                    <button
                      type="button"
                      onClick={() => setSourceSearch("")}
                      aria-label="검색어 지우기"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5C6370] hover:text-[#111111] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2]">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#5C6370] shrink-0" aria-hidden="true" />
                  <select
                    aria-label="데이터 출처 정렬 기준"
                    value={sourceSort}
                    onChange={(e) => setSourceSort(e.target.value as SourceSort)}
                    className="bg-transparent text-xs font-bold text-[#111111] outline-none cursor-pointer"
                  >
                    <option value="answers_desc">인용 빈도 높은 순</option>
                    <option value="questions_desc">등장 질문 많은 순</option>
                    <option value="surfaces_desc">참고 AI 많은 순</option>
                    <option value="domain_asc">도메인 이름 순</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Source Domain Card Grid */}
            {filteredSources.length === 0 ? (
              <FilterEmptyNotice
                message={
                  sourceScope === "brand" && sourceTypeFilter !== "all"
                    ? `${data.brand}에는 '${GENRANK_SOURCE_TYPE_META[sourceTypeFilter].label}' 유형 인용 출처가 아직 없습니다. 'GenRank 한국 TOP 출처' 탭에서 해당 유형의 대표 플랫폼을 확인해 보세요.`
                    : "선택한 조건과 일치하는 데이터 출처가 없습니다."
                }
                onReset={() => {
                  setSourceTypeFilter("all");
                  setSourceSearch("");
                }}
              />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredSources.slice(0, sourceVisibleCount).map((src, idx) => {
                    const typeMeta = GENRANK_SOURCE_TYPE_META[src.rawType];
                    const intensity = Math.max(8, Math.round((src.answers / maxSourceAnswers) * 100));
                    return (
                      <div
                        key={`${src.scope}-${src.domain}`}
                        className="p-3.5 rounded-[14px] bg-white border-[1.5px] border-[#E2E5EE] hover:border-[#0038FF] transition-colors flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-code text-[11px] font-black text-[#0038FF] tabular-nums">
                                #{idx + 1}
                              </span>
                              <a
                                href={src.sampleUrl}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="inline-flex items-center gap-1 font-mono-code text-xs font-extrabold text-[#111111] hover:text-[#0038FF] truncate"
                              >
                                <span className="truncate">{src.displayDomain}</span>
                                <ExternalLink className="w-3 h-3 text-[#5C6370] shrink-0" aria-hidden="true" />
                              </a>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span
                                className="inline-flex items-center h-5 px-2 rounded-full text-[10px] font-extrabold border"
                                style={{
                                  backgroundColor: typeMeta.bg,
                                  borderColor: typeMeta.border,
                                  color: typeMeta.color,
                                }}
                              >
                                {typeMeta.shortLabel}
                              </span>
                              <ChannelBadge channel={src.channel} short />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono-code text-base font-black text-[#111111] tabular-nums leading-none">
                              {src.answers.toLocaleString()}회
                            </div>
                            <div className="text-[10px] font-bold text-[#5C6370] mt-0.5">
                              인용 빈도
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${intensity}%`,
                                backgroundColor: sourceScope === "brand" ? "#0038FF" : "#FF4D00",
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5C6370] tabular-nums">
                            <span>등장 질문 {src.questions.toLocaleString()}개</span>
                            <span>참고 AI {src.surfaces}종</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredSources.length > sourceVisibleCount && (
                  <div className="flex justify-center pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSourceVisibleCount((c) => c + PAGE_STEP)}
                    >
                      출처 더 보기 ({sourceVisibleCount} / {filteredSources.length})
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: ALL BRAND MEASURED CATEGORIES & QUESTIONS             */}
        {/* ============================================================ */}
        {mainTab === "brand_categories" && (
          <div
            id="coverage-panel-brand_categories"
            role="tabpanel"
            aria-labelledby="coverage-tab-brand_categories"
            className="p-4 sm:p-5 space-y-4"
          >
            {/* Filter Pills + Search + Sort */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `전체 분야 (${brandCatStats.total})` },
                    { id: "top10", label: `TOP 10 진입 (${brandCatStats.top10})` },
                    { id: "L1", label: `대분류 L1 (${brandCatStats.l1})` },
                    { id: "L2", label: `중분류 L2 (${brandCatStats.l2})` },
                    { id: "L3", label: `세부분야 L3 (${brandCatStats.l3})` },
                    { id: "questions", label: `핵심 추천 질문 (${brandCatStats.questions})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setBrandCatFilter(pill.id);
                      setBrandCatVisibleCount(PAGE_STEP);
                    }}
                    className={cn(
                      "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap border",
                      brandCatFilter === pill.id
                        ? pill.id === "questions"
                          ? "bg-[#FF4D00] text-white border-[#FF4D00]"
                          : "bg-[#111111] text-white border-[#111111]"
                        : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none min-w-[180px]">
                  <Search
                    className="w-3.5 h-3.5 text-[#5C6370] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={brandCatSearch}
                    onChange={(e) => setBrandCatSearch(e.target.value)}
                    placeholder={
                      brandCatFilter === "questions"
                        ? "추천 질문 키워드 검색..."
                        : "측정 분야 이름 검색..."
                    }
                    aria-label="브랜드 측정 분야 및 질문 검색"
                    className="w-full sm:w-[210px] h-9 pl-8 pr-7 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] text-xs font-semibold text-[#111111] placeholder:text-[#7C8391]"
                  />
                  {brandCatSearch && (
                    <button
                      type="button"
                      onClick={() => setBrandCatSearch("")}
                      aria-label="검색어 지우기"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5C6370] hover:text-[#111111] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2]">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#5C6370] shrink-0" aria-hidden="true" />
                  {brandCatFilter === "questions" ? (
                    <select
                      aria-label="추천 질문 정렬 기준"
                      value={questionSort}
                      onChange={(e) => setQuestionSort(e.target.value as QuestionSort)}
                      className="bg-transparent text-xs font-bold text-[#111111] outline-none cursor-pointer"
                    >
                      <option value="rate_desc">추천률 높은 순</option>
                      <option value="mentions_desc">언급 빈도 순</option>
                      <option value="rank_asc">평균 순위 순</option>
                    </select>
                  ) : (
                    <select
                      aria-label="측정 분야 정렬 기준"
                      value={brandCatSort}
                      onChange={(e) => setBrandCatSort(e.target.value as BrandCatSort)}
                      className="bg-transparent text-xs font-bold text-[#111111] outline-none cursor-pointer"
                    >
                      <option value="rank_asc">순위 높은 순</option>
                      <option value="score_desc">AI 점수 높은 순</option>
                      <option value="name_asc">분야 이름 순</option>
                    </select>
                  )}
                </div>
              </div>
            </div>

            {brandCatFilter === "questions" ? (
              /* Measured Questions Card Grid */
              filteredQuestions.length === 0 ? (
                <FilterEmptyNotice
                  message="검색 조건에 맞는 측정 질문이 없습니다."
                  onReset={() => setBrandCatSearch("")}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredQuestions.map((q) => {
                    const statusLabel =
                      q.rate >= 70 ? "핵심 추천" : q.mentions > 0 ? "부분 추천" : "미추천";
                    return (
                      <div
                        key={q.slug}
                        className="p-4 rounded-[14px] bg-white border-[1.5px] border-[#E2E5EE] hover:border-[#0038FF] transition-colors flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border",
                                q.rate >= 70
                                  ? "bg-[#EDF1FF] text-[#0038FF] border-[#C4D2FF]"
                                  : q.mentions > 0
                                    ? "bg-[#FFF8CC] text-[#854D0E] border-[#FDE047]"
                                    : "bg-[#FFF0EA] text-[#D93E00] border-[#FFCBB5]"
                              )}
                            >
                              <HelpCircle className="w-3 h-3" aria-hidden="true" />
                              {statusLabel}
                            </span>
                            {q.meanRank !== null && (
                              <span className="font-mono-code text-xs font-black text-[#111111] tabular-nums">
                                평균 {q.meanRank}위
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] font-extrabold text-[#111111] leading-snug break-keep">
                            &ldquo;{q.text}&rdquo;
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="font-extrabold text-[#0038FF]">{q.rate}% 추천률</span>
                            <span className="font-mono-code font-semibold text-[#5C6370]">
                              언급 {q.mentions} / {q.trials}회
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(4, q.rate)}%`,
                                backgroundColor: q.rate >= 70 ? "#0038FF" : q.rate >= 35 ? "#FF4D00" : "#94A3B8",
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : filteredBrandCategories.length === 0 ? (
              <FilterEmptyNotice
                message="선택한 조건에 맞는 측정 분야가 없습니다."
                onReset={() => {
                  setBrandCatFilter("all");
                  setBrandCatSearch("");
                }}
              />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredBrandCategories.slice(0, brandCatVisibleCount).map((cat) => (
                    <BrandCategoryCard
                      key={cat.key}
                      cat={cat}
                      maxScore={maxBrandCatScore}
                      onSelect={() => onSelectBrandCategory(cat.key)}
                    />
                  ))}
                </div>

                {filteredBrandCategories.length > brandCatVisibleCount && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setBrandCatVisibleCount((c) => c + PAGE_STEP)}
                    >
                      분야 더 보기 ({brandCatVisibleCount} / {filteredBrandCategories.length})
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setBrandCatVisibleCount(filteredBrandCategories.length)}
                    >
                      전체 펼치기
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 4: GENRANK FULL CATEGORY DIRECTORY (12 L1 · 100 CATS)    */}
        {/* ============================================================ */}
        {mainTab === "catalog" && (
          <div
            id="coverage-panel-catalog"
            role="tabpanel"
            aria-labelledby="coverage-tab-catalog"
            className="p-4 sm:p-5 space-y-4"
          >
            {/* All 12 Level-1 Category Filter Pills */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#111111]">
                  GenRank 12개 전체 대분류 필터
                </span>
                <span className="text-[11px] font-semibold text-[#5C6370] tabular-nums">
                  {filteredCatalog.length}개 카테고리 표시 중 (스냅샷 {supportCatalog.loadedCategoriesCount}개 / 전체 {supportCatalog.totalCategoriesInIndex.toLocaleString()}개)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCatalogL1Filter("all");
                    setCatalogVisibleCount(PAGE_STEP);
                  }}
                  className={cn(
                    "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border",
                    catalogL1Filter === "all"
                      ? "bg-[#0038FF] text-white border-[#0038FF]"
                      : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                  )}
                >
                  전체 ({allCatalogCategories.length})
                </button>
                {supportCatalog.l1Categories.map((l1) => {
                  const childCount =
                    supportCatalog.l2Categories.filter((c) => c.parentKey === l1.key).length + 1;
                  const active = catalogL1Filter === l1.key;
                  return (
                    <button
                      key={l1.key}
                      type="button"
                      onClick={() => {
                        setCatalogL1Filter(l1.key);
                        setCatalogVisibleCount(PAGE_STEP);
                      }}
                      className={cn(
                        "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border whitespace-nowrap",
                        active
                          ? "bg-[#111111] text-white border-[#111111]"
                          : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                      )}
                    >
                      {l1.nameKo} ({childCount})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search & Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ECEEF4]">
              <div className="relative flex-1 min-w-[200px] max-w-[340px]">
                <Search
                  className="w-3.5 h-3.5 text-[#5C6370] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => {
                    setCatalogSearch(e.target.value);
                    setCatalogVisibleCount(PAGE_STEP);
                  }}
                  placeholder="카테고리명 또는 대표 브랜드 검색 (예: 패션, AI, 올리브영)..."
                  aria-label="전체 지원 카테고리 및 브랜드 검색"
                  className="w-full h-9 pl-8 pr-7 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] text-xs font-semibold text-[#111111] placeholder:text-[#7C8391]"
                />
                {catalogSearch && (
                  <button
                    type="button"
                    onClick={() => setCatalogSearch("")}
                    aria-label="검색어 지우기"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5C6370] hover:text-[#111111] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2]">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#5C6370] shrink-0" aria-hidden="true" />
                <select
                  aria-label="카테고리 정렬 기준"
                  value={catalogSort}
                  onChange={(e) => setCatalogSort(e.target.value as CatalogSort)}
                  className="bg-transparent text-xs font-bold text-[#111111] outline-none cursor-pointer"
                >
                  <option value="brands_desc">측정 브랜드 많은 순</option>
                  <option value="questions_desc">측정 질문 많은 순</option>
                  <option value="name_asc">가나다 순</option>
                </select>
              </div>
            </div>

            {/* Directory Card Grid */}
            {filteredCatalog.length === 0 ? (
              <FilterEmptyNotice
                message="검색 조건과 일치하는 카테고리가 없습니다."
                onReset={() => {
                  setCatalogL1Filter("all");
                  setCatalogSearch("");
                }}
              />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCatalog.slice(0, catalogVisibleCount).map((cat) => (
                    <div
                      key={cat.key}
                      className="p-4 rounded-[14px] bg-white border-[1.5px] border-[#E2E5EE] hover:border-[#0038FF] transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-extrabold border",
                              cat.level === 1
                                ? "bg-[#EDF1FF] text-[#0038FF] border-[#C4D2FF]"
                                : "bg-[#FAF9F6] text-[#52525B] border-[#E2E5EE]"
                            )}
                          >
                            {cat.level === 1 ? "대분류 L1" : cat.parentName || "중분류 L2"}
                          </span>
                          <div className="flex items-center gap-1.5 text-[11px] font-mono-code font-bold text-[#5C6370] tabular-nums">
                            <span>{cat.brands.toLocaleString()}개 브랜드</span>
                            <span>·</span>
                            <span>질문 {cat.questions}</span>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-sm font-black text-[#111111] leading-snug">
                            {cat.nameKo}
                          </h3>
                          <div className="text-[11px] text-[#5C6370] font-medium truncate">
                            {cat.nameEn}
                          </div>
                        </div>
                      </div>

                      {/* Top Leaders Chips (Click to analyze in /xray!) */}
                      <div className="pt-2.5 border-t border-[#F1F2F6] space-y-1.5">
                        <div className="text-[10.5px] font-bold text-[#5C6370]">
                          AI 추천 대표 브랜드 (클릭해 바로 분석)
                        </div>
                        {cat.leaders.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {cat.leaders.slice(0, 3).map((leader, idx) => (
                              <button
                                key={`${cat.key}-${leader.slug}`}
                                type="button"
                                onClick={() => onSelectBrand(leader.slug, cat.key)}
                                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#FAF9F6] border border-[#D4D8E2] hover:border-[#0038FF] hover:bg-[#EDF1FF] hover:text-[#0038FF] text-[11px] font-bold text-[#111111] transition-colors cursor-pointer"
                                title={
                                  leader.inSnapshot
                                    ? `${leader.name} 즉시 분석 보기`
                                    : `${leader.name} 실시간 AI 분석 조회`
                                }
                              >
                                <span
                                  className={cn(
                                    "w-1.5 h-1.5 rounded-full shrink-0",
                                    leader.inSnapshot ? "bg-[#0038FF]" : "bg-[#FF4D00]"
                                  )}
                                  aria-hidden="true"
                                />
                                <span className="font-mono-code text-[10px] text-[#5C6370]">
                                  #{idx + 1}
                                </span>
                                <span className="truncate max-w-[115px]">{leader.name}</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#7C8391] font-medium">
                            주간 순위 집계 준비 중인 세부 분류입니다.
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {filteredCatalog.length > catalogVisibleCount && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCatalogVisibleCount((c) => c + PAGE_STEP)}
                    >
                      카테고리 더 보기 ({catalogVisibleCount} / {filteredCatalog.length})
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCatalogVisibleCount(filteredCatalog.length)}
                    >
                      전체 {filteredCatalog.length}개 펼치기
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}

/* ========================================================================== */
/* Subcomponents                                                              */
/* ========================================================================== */

function PlatformMetricCard({
  platform,
  expanded,
  onToggleVersions,
  onInspectEngine,
}: {
  platform: PlatformCoverageItem;
  expanded: boolean;
  onToggleVersions: () => void;
  onInspectEngine: (engineId: AiEngineId) => void;
}) {
  const statusBadge =
    platform.status === "active"
      ? { label: "주간 활성", cls: "bg-[#EDF1FF] text-[#0038FF] border-[#C4D2FF]" }
      : platform.status === "recent_4w"
        ? { label: "4주 실측", cls: "bg-[#FFF0EA] text-[#FF4D00] border-[#FFCBB5]" }
        : { label: "지원 이력", cls: "bg-[#F3F4F6] text-[#52525B] border-[#E2E5EE]" };

  const recBadge =
    platform.recommended === "recommended"
      ? {
          icon: CheckCircle2,
          label: "추천됨",
          cls: "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]",
        }
      : platform.recommended === "not_recommended"
        ? {
            icon: XCircle,
            label: "미추천",
            cls: "bg-[#FFF0EA] text-[#D93E00] border-[#FFCBB5]",
          }
        : {
            icon: Clock,
            label: "이전 추적",
            cls: "bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]",
          };
  const RecIcon = recBadge.icon;

  return (
    <div
      className={cn(
        "rounded-[15px] bg-white border-[1.5px] p-4 flex flex-col justify-between gap-3 transition-all",
        platform.status === "active"
          ? "border-[#D9DEE8] hover:border-[#0038FF] hover:shadow-[0_10px_24px_-14px_rgba(0,56,255,0.22)]"
          : platform.status === "recent_4w"
            ? "border-[#F6D6C8] hover:border-[#FF4D00]"
            : "border-[#E6E8EF] bg-[#FCFCFB]"
      )}
    >
      {/* Top Row: Platform Name + Status */}
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: platform.color }}
                aria-hidden="true"
              />
              <h3 className="text-sm font-black text-[#111111] truncate">{platform.name}</h3>
            </div>
            <div className="text-[11px] font-semibold text-[#5C6370] truncate mt-0.5">
              {platform.modelVersion} · {platform.provider}
            </div>
          </div>

          <span
            className={cn(
              "px-2 py-0.5 rounded-full text-[10px] font-extrabold border whitespace-nowrap shrink-0",
              statusBadge.cls
            )}
          >
            {statusBadge.label}
          </span>
        </div>

        {/* Core Status Badges: Recommendation + Rank + Collection Type */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border whitespace-nowrap",
              recBadge.cls
            )}
          >
            <RecIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
            {recBadge.label}
          </span>

          {platform.rank !== null && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#111111] text-white font-mono-code text-[10.5px] font-extrabold tabular-nums">
              #{platform.rank}
              {platform.meanRank !== null && (
                <span className="text-[#CBD5E1] font-semibold ml-1">
                  (평균 {platform.meanRank}위)
                </span>
              )}
            </span>
          )}

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF9F6] border border-[#E2E5EE] text-[10px] font-bold text-[#52525B]">
            <Globe className="w-2.5 h-2.5" aria-hidden="true" />
            {platform.platformType === "search_serp" ? "검색 AI" : "대화형 AI"}
            {platform.weight > 0 && ` · ${Math.round(platform.weight * 100)}%`}
          </span>
        </div>
      </div>

      {/* Middle: Visual Mention Rate & Frequency Bar */}
      {platform.trials > 0 && platform.mentionRate !== null ? (
        <div className="p-2.5 rounded-[11px] bg-[#FAF9F6] border border-[#ECEEF4] space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-lg font-black font-display leading-none"
              style={{
                color:
                  platform.mentionRate >= 60
                    ? "#0038FF"
                    : platform.mentionRate > 0
                      ? "#111111"
                      : "#D93E00",
              }}
            >
              {platform.mentionRate}%
            </span>
            <span className="font-mono-code text-[11px] font-bold text-[#52525B]">
              언급 {platform.mentions} / {platform.trials}회
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#E2E5EE] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(platform.mentionRate > 0 ? 4 : 0, platform.mentionRate)}%`,
                backgroundColor: platform.color,
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-semibold text-[#5C6370] tabular-nums">
            <span>
              95% CI {platform.ciLow}~{platform.ciHigh}%
            </span>
            {platform.citationCount > 0 && (
              <span className="text-[#0038FF] font-bold">출처 {platform.citationCount}곳</span>
            )}
          </div>
        </div>
      ) : (
        <div className="p-2.5 rounded-[11px] bg-[#FAF9F6] border border-dashed border-[#D9DEE8] text-[11px] font-medium text-[#5C6370] leading-snug">
          <div>
            GenRank 지원 이력 플랫폼
            {platform.retiredAt ? ` (${platform.retiredAt} 기준 종료)` : ""}
          </div>
          <div className="text-[10px] text-[#7C8391] mt-0.5">
            현행 주간 지수 외 아카이브 모델
          </div>
        </div>
      )}

      {/* Footer: Legacy Versions Toggle & Inspect Engine CTA */}
      <div className="pt-2 border-t border-[#F1F2F6] space-y-2">
        <div className="flex items-center justify-between gap-2">
          {platform.legacyVersions.length > 0 ? (
            <button
              type="button"
              onClick={onToggleVersions}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#52525B] hover:text-[#111111] cursor-pointer"
            >
              <span>추적 버전 {platform.legacyVersions.length}종</span>
              {expanded ? (
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="font-mono-code text-[10px] text-[#7C8391] truncate">
              {platform.modelId}
            </span>
          )}

          {platform.engineId && (
            <button
              type="button"
              onClick={() => onInspectEngine(platform.engineId!)}
              className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0038FF] hover:underline cursor-pointer shrink-0"
            >
              <span>답변 보기</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {expanded && platform.legacyVersions.length > 0 && (
          <div className="p-2 rounded-[9px] bg-[#FAF9F6] border border-[#E6E8EF] space-y-1">
            {platform.legacyVersions.map((v) => (
              <div
                key={v.modelId}
                className="flex items-center justify-between gap-2 text-[10.5px] text-[#3F4450]"
              >
                <span className="truncate font-semibold">{v.name}</span>
                <span className="font-mono-code text-[10px] text-[#5C6370] shrink-0 tabular-nums">
                  {v.trials > 0 ? `${v.mentions}/${v.trials}회` : "아카이브"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BrandCategoryCard({
  cat,
  maxScore,
  onSelect,
}: {
  cat: BrandCategoryCoverageItem;
  maxScore: number;
  onSelect: () => void;
}) {
  const rankTier =
    cat.rank !== null && cat.rank <= 3
      ? { label: "TOP 3 최상위", cls: "bg-[#EDF1FF] text-[#0038FF] border-[#C4D2FF]" }
      : cat.rank !== null && cat.rank <= 10
        ? { label: "TOP 10 상위", cls: "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]" }
        : cat.rank !== null && cat.rank <= 30
          ? { label: "TOP 30", cls: "bg-[#FFF8CC] text-[#854D0E] border-[#FDE047]" }
          : { label: "순위권", cls: "bg-[#F3F4F6] text-[#52525B] border-[#E2E5EE]" };

  const barPct = Math.max(6, Math.min(100, Math.round((cat.score / maxScore) * 100)));

  return (
    <div
      className={cn(
        "p-4 rounded-[14px] bg-white border-[1.5px] transition-colors flex flex-col justify-between gap-3",
        cat.isPrimary
          ? "border-[#0038FF] bg-[#F7F9FF]"
          : "border-[#E2E5EE] hover:border-[#0038FF]"
      )}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E2E5EE] font-mono-code text-[10px] font-extrabold text-[#52525B]">
              L{cat.level}
            </span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-extrabold border",
                rankTier.cls
              )}
            >
              {rankTier.label}
            </span>
            {cat.isPrimary && (
              <span className="px-2 py-0.5 rounded-full bg-[#0038FF] text-white text-[10px] font-extrabold">
                현재 기준
              </span>
            )}
          </div>
          <span className="font-mono-code text-base font-black text-[#111111] tabular-nums">
            {cat.rank !== null ? `#${cat.rank}` : "—"}
          </span>
        </div>

        <h3 className="text-sm font-black text-[#111111] leading-snug break-keep">
          {cat.name}
        </h3>
      </div>

      <div className="space-y-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#5C6370] tabular-nums">
            <span>AI 추천 점수</span>
            <span className="font-mono-code font-bold text-[#111111]">
              {cat.score.toLocaleString()}점
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${barPct}%`,
                backgroundColor: cat.isPrimary ? "#0038FF" : "#FF4D00",
              }}
            />
          </div>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onSelect}
            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0038FF] hover:underline cursor-pointer"
          >
            <span>{cat.isPrimary ? "현재 분석 중" : "이 분야 기준으로 보기"}</span>
            {!cat.isPrimary && <ArrowRight className="w-3 h-3" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function FilterEmptyNotice({
  message,
  onReset,
}: {
  message: string;
  onReset: () => void;
}) {
  return (
    <div className="p-8 rounded-[14px] border-[1.5px] border-dashed border-[#D4D8E2] bg-[#FAF9F6] text-center space-y-3">
      <p className="text-xs font-semibold text-[#52525B]">{message}</p>
      <Button variant="secondary" size="sm" onClick={onReset}>
        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        필터 초기화
      </Button>
    </div>
  );
}
