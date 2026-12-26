"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  Cpu,
  Database,
  FolderKanban,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { GenRankSupportCatalog, GradeTier } from "@/domain/types";
import { GENRANK_SOURCE_TYPES } from "@/domain/types";
import { Button, Card, GradeBadge } from "@/components/ui/primitives";
import { Chrome3DSphere, Chrome3DXRayLens } from "@/components/ui/Chrome3DIcons";
import { cn } from "@/lib/utils";

export interface FeaturedBrandSummary {
  slug: string;
  name: string;
  categoryKey: string;
  categoryName: string;
  rank: number | null;
  mentionRate: number;
  grade: GradeTier;
  categoriesCount: number;
  sourcesCount: number;
}

type FeaturedSort = "rate_desc" | "rank_asc" | "name_asc";
type CatalogSort = "brands_desc" | "questions_desc" | "name_asc";

const CATALOG_PAGE_STEP = 12;

export function BrandSelectorHub({
  featuredBrands,
  supportCatalog,
  loading,
  onSelectBrand,
}: {
  featuredBrands: FeaturedBrandSummary[];
  supportCatalog: GenRankSupportCatalog;
  loading: boolean;
  onSelectBrand: (brandQuery: string, categoryKey?: string) => void;
}) {
  const [heroQuery, setHeroQuery] = useState("");

  // Featured brands filter & sort
  const [featuredCatFilter, setFeaturedCatFilter] = useState<string>("all");
  const [featuredSort, setFeaturedSort] = useState<FeaturedSort>("rate_desc");

  // Full GenRank category directory filter, search & sort
  const [catalogL1Filter, setCatalogL1Filter] = useState<string>("all");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogSort, setCatalogSort] = useState<CatalogSort>("brands_desc");
  const [catalogVisibleCount, setCatalogVisibleCount] = useState(CATALOG_PAGE_STEP);

  const featuredCategories = useMemo(() => {
    const names = Array.from(new Set(featuredBrands.map((b) => b.categoryName)));
    return names;
  }, [featuredBrands]);

  const filteredFeatured = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    const list = featuredBrands.filter((b) => {
      if (featuredCatFilter !== "all" && b.categoryName !== featuredCatFilter) return false;
      if (
        q &&
        !b.name.toLowerCase().includes(q) &&
        !b.slug.toLowerCase().includes(q) &&
        !b.categoryName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (featuredSort) {
        case "rank_asc":
          return (a.rank ?? 999) - (b.rank ?? 999) || b.mentionRate - a.mentionRate;
        case "name_asc":
          return a.name.localeCompare(b.name, "ko");
        case "rate_desc":
        default:
          return b.mentionRate - a.mentionRate || (a.rank ?? 999) - (b.rank ?? 999);
      }
    });
  }, [featuredBrands, featuredCatFilter, heroQuery, featuredSort]);

  const allCatalogCategories = useMemo(
    () => [...supportCatalog.l1Categories, ...supportCatalog.l2Categories],
    [supportCatalog.l1Categories, supportCatalog.l2Categories]
  );

  // Instant leader matches when typing in hero search bar
  const instantLeaderMatches = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    if (q.length < 1) return [];
    const seen = new Set<string>();
    const matches: Array<{
      slug: string;
      name: string;
      categoryKey: string;
      categoryName: string;
      inSnapshot: boolean;
    }> = [];

    for (const b of featuredBrands) {
      if (
        b.name.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        b.categoryName.toLowerCase().includes(q)
      ) {
        seen.add(b.slug);
        matches.push({
          slug: b.slug,
          name: b.name,
          categoryKey: b.categoryKey,
          categoryName: b.categoryName,
          inSnapshot: true,
        });
      }
    }

    for (const cat of allCatalogCategories) {
      for (const leader of cat.leaders) {
        if (seen.has(leader.slug)) continue;
        if (
          leader.name.toLowerCase().includes(q) ||
          leader.slug.toLowerCase().includes(q) ||
          cat.nameKo.toLowerCase().includes(q)
        ) {
          seen.add(leader.slug);
          matches.push({
            slug: leader.slug,
            name: leader.name,
            categoryKey: cat.key,
            categoryName: cat.nameKo,
            inSnapshot: leader.inSnapshot,
          });
          if (matches.length >= 8) return matches;
        }
      }
    }
    return matches;
  }, [heroQuery, featuredBrands, allCatalogCategories]);

  const filteredCatalog = useMemo(() => {
    const q = (catalogSearch || heroQuery).trim().toLowerCase();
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
  }, [allCatalogCategories, catalogL1Filter, catalogSearch, heroQuery, catalogSort]);

  const totalPlatformCount =
    supportCatalog.activePlatformCount +
    supportCatalog.recentPlatformCount +
    supportCatalog.archivedPlatformCount;

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 pt-7 sm:pt-10 pb-14 space-y-8">
      {/* Hero Brand Search & Scope Banner */}
      <Card className="p-5 sm:p-8 bg-gradient-to-br from-white via-[#FAF9F6] to-[#EFF3FF] border-[1.5px] border-[#C4D2FF] overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-[720px] flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0038FF] text-white text-[11px] font-black shadow-xs">
                <Chrome3DSphere variant="yellow" size={13} />
                <span>AI 추천 분석 · 브랜드 선택</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#D4D8E2] text-[11px] font-bold text-[#3F4450]">
                <Sparkles className="w-3 h-3 text-[#0038FF]" aria-hidden="true" />
                {supportCatalog.edition} 에디션 · {totalPlatformCount}개 AI 플랫폼 지원
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[36px] font-black font-display text-[#111111] tracking-[-0.035em] leading-[1.18] break-keep">
                어떤 브랜드의 <span className="text-[#0038FF]">AI 추천 근거</span>를
                <br className="hidden sm:block" /> 분석할까요?
              </h1>
              <p className="text-xs sm:text-sm text-[#3F4450] font-medium leading-relaxed break-keep">
                궁금한 브랜드를 직접 검색하거나 아래{" "}
                <strong className="text-[#111111]">인기 브랜드</strong> 또는{" "}
                <strong className="text-[#111111]">
                  GenRank {supportCatalog.l1Categories.length}개 대분류({supportCatalog.loadedCategoriesCount}개 분야)
                </strong>
                에서 원하는 브랜드를 선택하면 전체 AI 플랫폼 추천 현황과 실제 답변 근거를 바로 확인할 수 있습니다.
              </p>
            </div>

            {/* Primary Brand Search Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (heroQuery.trim()) {
                  onSelectBrand(heroQuery.trim());
                }
              }}
              className="space-y-2.5"
            >
              <label htmlFor="selector-brand-search" className="sr-only">
                분석할 브랜드 이름 검색
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-[16px] bg-white border-[2px] border-[#D4D8E2] focus-within:border-[#0038FF] shadow-[0_10px_24px_-14px_rgba(0,56,255,0.22)] transition-colors">
                <div className="relative flex items-center flex-1 px-2.5 gap-2.5 h-11">
                  <Search className="w-5 h-5 text-[#0038FF] shrink-0" aria-hidden="true" />
                  <input
                    id="selector-brand-search"
                    type="text"
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                    placeholder="브랜드명 입력 (예: 토스, 올리브영, 유니클로, 기아 EV3, 삼성전자...)"
                    className="w-full bg-transparent text-sm sm:text-[15px] font-semibold text-[#111111] placeholder:text-[#7C8391] outline-none pr-6"
                  />
                  {heroQuery && (
                    <button
                      type="button"
                      onClick={() => setHeroQuery("")}
                      aria-label="검색어 지우기"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5C6370] hover:text-[#111111] p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={loading}
                  disabled={!heroQuery.trim()}
                  className="sm:h-11 sm:px-6 rounded-[11px] text-sm"
                >
                  <span>브랜드 분석</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>

              {/* Instant Search Suggestions Strip */}
              {instantLeaderMatches.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 px-1">
                  <span className="text-[11px] font-extrabold text-[#5C6370] mr-1">
                    바로 선택:
                  </span>
                  {instantLeaderMatches.map((item) => (
                    <button
                      key={`quick-${item.slug}`}
                      type="button"
                      onClick={() => onSelectBrand(item.slug, item.categoryKey)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white border border-[#C4D2FF] hover:border-[#0038FF] hover:bg-[#EDF1FF] text-xs font-bold text-[#111111] hover:text-[#0038FF] transition-colors cursor-pointer"
                    >
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full shrink-0",
                          item.inSnapshot ? "bg-[#0038FF]" : "bg-[#FF4D00]"
                        )}
                        aria-hidden="true"
                      />
                      <span>{item.name}</span>
                      <span className="text-[10.5px] font-medium text-[#5C6370]">
                        {item.categoryName}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>

          {/* Right: Compact Coverage Summary Tiles */}
          <div className="hidden lg:flex flex-col items-end gap-3 shrink-0">
            <Chrome3DXRayLens size={64} />
            <div className="grid grid-cols-1 gap-2 w-[250px]">
              {[
                {
                  icon: Cpu,
                  label: "지원 AI 플랫폼",
                  value: `${totalPlatformCount}개 (${supportCatalog.totalModelsTracked}모델)`,
                  color: "#0038FF",
                },
                {
                  icon: Database,
                  label: "데이터 출처 채널",
                  value: `${GENRANK_SOURCE_TYPES.length}개 유형 전체`,
                  color: "#FF4D00",
                },
                {
                  icon: FolderKanban,
                  label: "지원 카테고리",
                  value: `${supportCatalog.l1Categories.length}대분류 · ${supportCatalog.totalCategoriesInIndex.toLocaleString()}분야`,
                  color: "#111111",
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="px-3.5 py-2.5 rounded-[13px] bg-white/95 border border-[#E2E5EE] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#52525B]">
                      <Icon className="w-3.5 h-3.5 text-[#0038FF]" aria-hidden="true" />
                      {stat.label}
                    </span>
                    <span
                      className="font-mono-code font-black tabular-nums"
                      style={{ color: stat.color }}
                    >
                      {stat.value}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* Section 1: Instant-Analysis Featured Brands Card Grid */}
      <section aria-label="즉시 분석 가능한 대표 브랜드" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0038FF]">
              <span className="w-2 h-2 rounded-full bg-[#0038FF]" aria-hidden="true" />
              <span>INSTANT X-RAY · 즉시 분석 가능</span>
            </div>
            <h2 className="text-lg sm:text-[22px] font-black font-display text-[#111111] mt-0.5">
              인기 대표 브랜드 바로 선택하기
            </h2>
            <p className="text-xs text-[#5C6370] mt-0.5">
              브랜드 카드를 클릭하면 {totalPlatformCount}개 AI 플랫폼 분석, 실제 답변 원문, 참고 출처 및 개선 처방이 즉시 열립니다.
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] self-start md:self-auto">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#5C6370] shrink-0" aria-hidden="true" />
            <select
              aria-label="인기 브랜드 정렬 기준"
              value={featuredSort}
              onChange={(e) => setFeaturedSort(e.target.value as FeaturedSort)}
              className="bg-transparent text-xs font-bold text-[#111111] outline-none cursor-pointer"
            >
              <option value="rate_desc">AI 추천률 높은 순</option>
              <option value="rank_asc">분야 순위 높은 순</option>
              <option value="name_asc">브랜드 이름 순</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills for Featured Brands */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFeaturedCatFilter("all")}
            className={cn(
              "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border",
              featuredCatFilter === "all"
                ? "bg-[#111111] text-white border-[#111111]"
                : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
            )}
          >
            전체 ({featuredBrands.length})
          </button>
          {featuredCategories.map((catName) => {
            const count = featuredBrands.filter((b) => b.categoryName === catName).length;
            const active = featuredCatFilter === catName;
            return (
              <button
                key={catName}
                type="button"
                onClick={() => setFeaturedCatFilter(active ? "all" : catName)}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border whitespace-nowrap",
                  active
                    ? "bg-[#0038FF] text-white border-[#0038FF]"
                    : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                )}
              >
                {catName} ({count})
              </button>
            );
          })}
        </div>

        {/* Featured Brand Cards */}
        {filteredFeatured.length === 0 ? (
          <div className="p-6 rounded-[16px] border-[1.5px] border-dashed border-[#D4D8E2] bg-white text-center space-y-2.5">
            <p className="text-xs font-semibold text-[#52525B]">
              인기 대표 브랜드 중 일치하는 항목이 없습니다. 상단{" "}
              <strong className="text-[#FF4D00]">브랜드 분석</strong> 버튼으로 실시간 조회하거나 아래 전체 카테고리에서 찾아보세요.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setHeroQuery("");
                setFeaturedCatFilter("all");
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              필터 초기화
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {filteredFeatured.map((brand) => (
              <button
                key={brand.slug}
                type="button"
                disabled={loading}
                onClick={() => onSelectBrand(brand.slug, brand.categoryKey)}
                className="group text-left p-4 rounded-[16px] chrome-card chrome-card-hover flex flex-col justify-between gap-3.5 cursor-pointer disabled:opacity-60"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-[#EDF1FF] text-[#0038FF] text-[10.5px] font-extrabold truncate max-w-full">
                        {brand.categoryName}
                      </span>
                      <h3 className="text-[15px] font-black text-[#111111] group-hover:text-[#0038FF] transition-colors leading-snug truncate">
                        {brand.name}
                      </h3>
                    </div>
                    <GradeBadge grade={brand.grade} size="md" />
                  </div>

                  {/* Key Metrics Bar */}
                  <div className="p-2.5 rounded-[11px] bg-[#FAF9F6] border border-[#ECEEF4] space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-base font-black font-display text-[#0038FF] leading-none">
                        {brand.mentionRate}%
                      </span>
                      <span className="font-mono-code text-[11px] font-extrabold text-[#111111]">
                        {brand.rank ? `분야 #${brand.rank}` : "순위 집계"}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#E2E5EE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0038FF]"
                        style={{ width: `${Math.max(6, Math.min(100, brand.mentionRate))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#5C6370] tabular-nums">
                      <span>측정 {brand.categoriesCount}개 분야</span>
                      <span>출처 {brand.sourcesCount}곳+</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-extrabold text-[#0038FF] pt-1 border-t border-[#F1F2F6]">
                  <span>AI 추천 분석 보기</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: GenRank Full 12-L1 / 100-Category Brand Explorer */}
      <section aria-label="전체 카테고리별 브랜드 선택" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#FF4D00]">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ALL CATEGORIES · GenRank 전체 지원 분야</span>
            </div>
            <h2 className="text-lg sm:text-[22px] font-black font-display text-[#111111] mt-0.5">
              전체 카테고리에서 브랜드 골라 분석하기
            </h2>
            <p className="text-xs text-[#5C6370] mt-0.5">
              12개 대분류 · {supportCatalog.loadedCategoriesCount}개 분야의 AI 추천 상위 브랜드를 누락 없이 탐색할 수 있습니다.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-[#5C6370]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#0038FF]" />
              즉시 분석
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#FF4D00]" />
              실시간 탐색
            </span>
          </div>
        </div>

        <Card className="p-4 sm:p-5 space-y-4">
          {/* All 12 Level-1 Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCatalogL1Filter("all");
                setCatalogVisibleCount(CATALOG_PAGE_STEP);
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
              const count =
                supportCatalog.l2Categories.filter((c) => c.parentKey === l1.key).length + 1;
              const active = catalogL1Filter === l1.key;
              return (
                <button
                  key={l1.key}
                  type="button"
                  onClick={() => {
                    setCatalogL1Filter(l1.key);
                    setCatalogVisibleCount(CATALOG_PAGE_STEP);
                  }}
                  className={cn(
                    "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border whitespace-nowrap",
                    active
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                  )}
                >
                  {l1.nameKo} ({count})
                </button>
              );
            })}
          </div>

          {/* Search & Sort Controls */}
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
                  setCatalogVisibleCount(CATALOG_PAGE_STEP);
                }}
                placeholder="카테고리 또는 대표 브랜드 검색..."
                aria-label="카테고리 및 대표 브랜드 검색"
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

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-[#5C6370] tabular-nums hidden sm:inline">
                {filteredCatalog.length}개 분야
              </span>
              <div className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2]">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#5C6370] shrink-0" aria-hidden="true" />
                <select
                  aria-label="전체 카테고리 정렬 기준"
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
          </div>

          {/* Category Cards Grid */}
          {filteredCatalog.length === 0 ? (
            <div className="p-8 rounded-[14px] border-[1.5px] border-dashed border-[#D4D8E2] bg-[#FAF9F6] text-center space-y-3">
              <p className="text-xs font-semibold text-[#52525B]">
                조건과 일치하는 카테고리나 브랜드가 없습니다.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCatalogL1Filter("all");
                  setCatalogSearch("");
                  setHeroQuery("");
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                필터 초기화
              </Button>
            </div>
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
                        <span className="font-mono-code text-[11px] font-bold text-[#5C6370] tabular-nums">
                          {cat.brands.toLocaleString()}개 브랜드 · 질문 {cat.questions}
                        </span>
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

                    <div className="pt-2.5 border-t border-[#F1F2F6] space-y-1.5">
                      <div className="text-[10.5px] font-bold text-[#5C6370]">
                        AI 추천 브랜드 선택
                      </div>
                      {cat.leaders.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {cat.leaders.slice(0, 3).map((leader, idx) => (
                            <button
                              key={`${cat.key}-${leader.slug}`}
                              type="button"
                              disabled={loading}
                              onClick={() => onSelectBrand(leader.slug, cat.key)}
                              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#FAF9F6] border border-[#D4D8E2] hover:border-[#0038FF] hover:bg-[#EDF1FF] hover:text-[#0038FF] text-[11px] font-bold text-[#111111] transition-colors cursor-pointer disabled:opacity-50"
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
                    onClick={() => setCatalogVisibleCount((c) => c + CATALOG_PAGE_STEP)}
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
        </Card>
      </section>
    </div>
  );
}
