"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  GitCompareArrows,
  Globe,
  Layers,
  MessageSquareText,
  Network,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { AiEngineId, BrandXRayResponse, GenRankSupportCatalog } from "@/domain/types";
import { CHANNEL_META } from "@/domain/types";
import { tokenizeEvidenceText } from "@/domain/analytics";
import {
  resolveSmartSearchDestination,
  searchAllKoreanAdminDistricts,
} from "@/domain/korea-admin-regions";
import {
  Button,
  Card,
  ChannelBadge,
  DeltaBadge,
  ENGINE_FRIENDLY_NAME,
  ENGINE_LIGHT_COLOR,
  EmptyState,
  GradeBadge,
  SignificanceBadge,
  SkeletonBox,
} from "@/components/ui/primitives";
import { Chrome3DSphere, Chrome3DXRayLens } from "@/components/ui/Chrome3DIcons";
import {
  BrandSelectorHub,
  type FeaturedBrandSummary,
} from "@/components/xray/BrandSelectorHub";
import { PlatformCoverageHub } from "@/components/xray/PlatformCoverageHub";
import { ShareModal } from "@/components/share/ShareModal";
import { GenRankSource } from "@/components/ui/GenRankSource";
import {
  cleanMarkdownForDisplay,
  cn,
  formatDomainDisplay,
  sanitizeSearchQuery,
  withJosa,
} from "@/lib/utils";

const CitationGapTable = dynamic(
  () => import("./CitationGapTable").then((m) => m.CitationGapTable),
  { loading: () => <SkeletonBox className="h-[300px] w-full" /> }
);

const CitationFlowGraph = dynamic(
  () => import("@/components/xray/CitationFlowGraph").then((m) => m.CitationFlowGraph),
  { ssr: false, loading: () => <SkeletonBox className="h-[520px] w-full" /> }
);

const ConfidenceIntervalChart = dynamic(
  () => import("@/components/charts/EChartsPanels").then((m) => m.ConfidenceIntervalChart),
  { ssr: false, loading: () => <SkeletonBox className="h-[265px] w-full" /> }
);

const WeeklyRankChart = dynamic(
  () => import("@/components/charts/EChartsPanels").then((m) => m.WeeklyRankChart),
  { ssr: false, loading: () => <SkeletonBox className="h-[210px] w-full" /> }
);

type XRayDetailTab = "answers" | "flow" | "gaps" | "geo";

function ChartSlot({ children, height }: { children: React.ReactNode; height: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "500px 0px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className={height}>{visible ? children : <SkeletonBox className="h-full w-full" />}</div>;
}

export function XRayClient({
  initialBrand: requestedBrand,
  initialData: data,
  featuredBrands,
  supportCatalog,
}: {
  initialBrand: string;
  initialData: BrandXRayResponse | null;
  featuredBrands: FeaturedBrandSummary[];
  supportCatalog: GenRankSupportCatalog;
}) {
  const router = useRouter();
  const firstEngine = data?.engines.find((e) => e.available && e.citations.length > 0)?.engine || "chatgpt";
  const [selectedEngine, setSelectedEngine] = useState<AiEngineId>(firstEngine);
  const [activeDetailTab, setActiveDetailTab] = useState<XRayDetailTab>("answers");
  const [loading, startTransition] = useTransition();
  const pendingCategory = useRef<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEngine(firstEngine);
    setActiveDetailTab("answers");
    if (data && pendingCategory.current === requestedBrand) {
      toast.success(`${data.brand} · '${data.categoryName}' 기준으로 분석을 전환했습니다.`);
    }
    pendingCategory.current = null;
  }, [data, requestedBrand, firstEngine]);

  // Keyboard shortcuts 1~6 to switch all 6 active engine tabs in Inspector
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const map: Record<string, AiEngineId> = {
        "1": "chatgpt",
        "2": "naver",
        "3": "claude",
        "4": "gemini",
        "5": "google_aio",
        "6": "naver_tab",
      };
      if (map[e.key]) {
        setSelectedEngine(map[e.key]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadBrand = (target: string, categoryOverride?: string) => {
    const cleaned = sanitizeSearchQuery(target);
    if (!cleaned) {
      toast.error("분석할 브랜드 이름을 입력해 주세요.");
      return;
    }
    // If user typed a local "<동네> <업종>" query (e.g. "구미 미용실", "강남 치과"), route straight to /map!
    const smartDest = resolveSmartSearchDestination(cleaned);
    if (!categoryOverride && smartDest.startsWith("/map?")) {
      router.push(smartDest);
      return;
    }
    const qs = new URLSearchParams({ brand: cleaned });
    if (categoryOverride) qs.set("category", categoryOverride);
    pendingCategory.current = categoryOverride ? cleaned : null;
    // The page already resolves the report on the server during navigation.
    startTransition(() => router.push(`/xray?${qs.toString()}`));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToSelector = () => {
    router.push("/xray");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleInspectEngine = (engineId: AiEngineId) => {
    setSelectedEngine(engineId);
    setActiveDetailTab("answers");
    const targetEl = document.getElementById("xray-deep-dive");
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Detect if an unfound query contains a Korean region name (e.g. "구미 노래방") to provide helpful local links
  const matchedLocalDistrict =
    !data && requestedBrand
      ? (() => {
          const tokens = requestedBrand.trim().split(/\s+/).filter((t) => t.length >= 2);
          for (const t of tokens) {
            const hit = searchAllKoreanAdminDistricts(t, 1)[0];
            if (hit) return hit;
          }
          return null;
        })()
      : null;

  const handleCopyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("개선 체크리스트가 클립보드에 복사되었습니다.");
    setTimeout(() => setCopiedId(null), 1800);
  };

  const activeEngineData =
    data?.engines.find((e) => e.engine === selectedEngine) || data?.engines[0] || null;
  const activeEngineReason = data?.decisionInsights?.engineReasons.find(
    (r) => r.engine === activeEngineData?.engine
  );
  const isSyntheticSummary = Boolean(activeEngineData?.answerText.startsWith("[요약 데이터]"));
  const cleanedAnswer = activeEngineData
    ? cleanMarkdownForDisplay(activeEngineData.answerText.replace(/^\[요약 데이터\]\s*/, ""))
    : "";

  // Deduplicated peer comparison links (combines alternatives + coMentions into one clean strip)
  const peerBrands = data
    ? Array.from(
        new Map(
          [
            ...(data.coMentions || []).map((c) => [
              c.slug,
              { slug: c.slug, name: c.name, count: c.count as number | null },
            ]),
            ...(data.decisionInsights?.alternatives || []).map((a) => [
              a.slug,
              { slug: a.slug, name: a.name, count: null as number | null },
            ]),
          ] as Array<[string, { slug: string; name: string; count: number | null }]>
        ).values()
      ).slice(0, 5)
    : [];

  // Default '/xray' entry with no brand selected -> Show dedicated Brand Selection Hub!
  if (!data && !requestedBrand) {
    return (
      <BrandSelectorHub
        featuredBrands={featuredBrands}
        supportCatalog={supportCatalog}
        loading={loading}
        onSelectBrand={(brandSlug, categoryKey) => loadBrand(brandSlug, categoryKey)}
      />
    );
  }

  return (
    <div className="pb-12">
      {/* Sticky Light Control Bar (Desktop Sticky, Mobile Non-Sticky for Maximum Reading Area) */}
      <div className="md:sticky md:top-[66px] z-30 bg-[#FAF9F6]/92 backdrop-blur-md border-b border-[#E2E5EE]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <Button
              variant="secondary"
              size="md"
              onClick={goToSelector}
              className="shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              브랜드 선택
            </Button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadBrand(String(new FormData(e.currentTarget).get("brand") || ""));
              }}
              className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]"
            >
              <div className="relative flex-1 min-w-[160px] max-w-[250px]">
                <Search
                  className="w-4 h-4 text-[#0038FF] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  key={requestedBrand}
                  name="brand"
                  defaultValue={data?.brand || requestedBrand}
                  aria-label="분석할 브랜드 이름 입력"
                  placeholder="다른 브랜드 검색..."
                  className="w-full h-10 pl-9 pr-3 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] text-sm font-semibold text-[#111111]"
                />
              </div>

              <select
                aria-label="인기 브랜드 빠르게 바꾸기"
                value={featuredBrands.some((b) => b.slug === data?.slug) ? data?.slug : ""}
                onChange={(e) => e.target.value && loadBrand(e.target.value)}
                className="h-10 px-3 py-0 leading-normal rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] text-xs font-bold text-[#111111] min-w-[175px]"
              >
                <option value="">인기 브랜드 바로 선택</option>
                {featuredBrands.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name} ({b.categoryName})
                  </option>
                ))}
              </select>

              <Button type="submit" variant="primary" size="md" loading={loading}>
                분석하기
              </Button>
            </form>
          </div>

          {data && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  const el = document.getElementById("xray-full-coverage");
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                <Layers className="w-4 h-4 text-[#0038FF]" aria-hidden="true" />
                전체 지원 범위 ({data.allPlatforms.length}플랫폼)
              </Button>
              <Button variant="cobalt" size="md" onClick={() => setShareOpen(true)}>
                <Share2 className="w-4 h-4" aria-hidden="true" />
                결과 카드 공유
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 pt-7 space-y-6">
        {!data ? (
          <EmptyState
            title={`‘${requestedBrand}’의 AI 추천 결과를 찾을 수 없습니다`}
            description={
              matchedLocalDistrict
                ? `현재 화면은 전국 브랜드 분석 화면이며, 입력하신 업종은 GenRank AI 지수에 아직 미집계된 분야일 수 있습니다. 네이버 지도에서 바로 찾거나 ${matchedLocalDistrict.displayName}의 지원 업종을 확인해 보세요.`
                : "저장된 결과가 없거나 추가 조회가 지연될 수 있습니다. 철자를 확인하거나 아래 브랜드를 선택해 보세요."
            }
            action={
              <div className="space-y-3">
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="cobalt" size="md" onClick={goToSelector}>
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    브랜드 선택 화면으로 돌아가기
                  </Button>
                </div>
                {matchedLocalDistrict && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <a
                      href={`https://map.naver.com/p/search/${encodeURIComponent(requestedBrand)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-[#16A34A] text-white text-xs font-extrabold hover:bg-[#15803D]"
                    >
                      네이버 지도에서 &lsquo;{requestedBrand}&rsquo; 바로 보기
                    </a>
                    <Link
                      href={`/map?industry=places-cafes&region=${encodeURIComponent(matchedLocalDistrict.slug)}`}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] bg-[#0038FF] text-white text-xs font-extrabold hover:bg-[#0029CC]"
                    >
                      {matchedLocalDistrict.displayName} AI 추천 지도 보기 →
                    </Link>
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  {featuredBrands.map((b) => (
                    <Button
                      key={b.slug}
                      variant="secondary"
                      size="md"
                      onClick={() => loadBrand(b.slug)}
                    >
                      {b.name} 분석 보기
                    </Button>
                  ))}
                </div>
              </div>
            }
          />
        ) : (
          <>
            {/* Section 0: Integrated Brand Header + Single-Row Metric Strip (Replaces 4 giant KPI cards + tech box) */}
            <header className="relative overflow-hidden flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-1">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[rgba(0,56,255,0.07)] to-transparent xray-scan-line"
              />
              <div className="flex items-center gap-3.5">
                <Chrome3DXRayLens size={52} className="hidden sm:block shrink-0" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#5C6370] mb-1">
                    <GenRankSource page="c" slug={data.categoryKey} label={data.categoryName} />
                    <span>{data.edition} 주간 집계</span>
                    <GenRankSource page="e" slug={data.slug} />
                    {data.summary.overallSignificance !== "unranked" && (
                      <SignificanceBadge significance={data.summary.overallSignificance} />
                    )}
                  </div>
                  <h1 className="text-2xl sm:text-[32px] font-black font-display text-[#111111] tracking-[-0.035em] flex flex-wrap items-baseline gap-2">
                    <span>{data.brand}</span>
                    <span className="text-sm sm:text-base font-bold text-[#0038FF]">
                      AI 추천 원인 분석
                    </span>
                  </h1>
                </div>
              </div>

              {/* Compact 4-Metric Inline Strip */}
              <div
                aria-label="핵심 요약 지표"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-0 bg-white border-[1.5px] border-[#D9DEE8] rounded-[16px] p-2.5 sm:p-0 sm:divide-x divide-[#ECEEF4] shadow-[0_6px_18px_-12px_rgba(17,17,17,0.12)]"
              >
                <div className="px-3.5 py-2 flex flex-col justify-center">
                  <span className="text-[11px] font-bold text-[#5C6370]">분야 순위</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-xl font-black font-display tabular-nums text-[#111111] leading-none">
                      {data.summary.nationalRank ? `#${data.summary.nationalRank}` : "—"}
                    </span>
                    <DeltaBadge delta={data.summary.avgWeeklyDelta} />
                  </div>
                </div>

                <div className="px-3.5 py-2 flex items-center justify-between gap-2.5">
                  <div>
                    <span className="text-[11px] font-bold text-[#5C6370] block">종합 등급</span>
                    <span className="text-xs font-extrabold text-[#111111] mt-0.5 block">
                      {data.summary.availableEngineCount}개 AI 집계
                    </span>
                  </div>
                  <GradeBadge grade={data.summary.grade} size="md" />
                </div>

                <div className="px-3.5 py-2 flex flex-col justify-center">
                  <span className="text-[11px] font-bold text-[#5C6370]">6개 AI 평균 추천률</span>
                  <span className="text-xl font-black font-display tabular-nums text-[#0038FF] leading-none mt-1">
                    {data.summary.avgMentionRate}%
                  </span>
                </div>

                <div className="px-3.5 py-2 flex flex-col justify-center min-w-[132px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#5C6370]">AI 의견 일치도</span>
                    <span className="font-mono-code text-xs font-black text-[#111111] tabular-nums">
                      {data.summary.consensusScore}/100
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${data.summary.consensusScore}%`,
                        backgroundColor:
                          data.summary.consensusScore >= 70
                            ? "#0038FF"
                            : data.summary.consensusScore >= 45
                              ? "#FFD400"
                              : "#FF4D00",
                      }}
                    />
                  </div>
                </div>
              </div>
            </header>

            {/* Section 1: Slim Executive AI Final Verdict Card (Above-the-Fold Focus) */}
            {data.decisionInsights && (
              <section aria-label="6개 AI 최종 종합 판단 리포트">
                <Card className="p-5 sm:p-6 space-y-4 bg-gradient-to-br from-white via-[#FAF9F6] to-[#F1F5FF] border-[1.5px] border-[#C4D2FF]">
                  {/* Header + One-Line Verdict */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0038FF] text-white text-xs font-black shadow-xs">
                        <Chrome3DSphere variant="yellow" size={14} />
                        <span>AI 답변 요약 · {withJosa(data.brand, "을/를")} 추천한 이유</span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white border border-[#D4D8E2] text-[11px] font-extrabold text-[#3F4450]">
                        {data.decisionInsights.finalVerdict.confidenceLabel}
                      </span>
                    </div>

                    <h2 className="text-[17px] sm:text-[20px] font-black font-display text-[#111111] leading-[1.45] break-keep">
                      {data.decisionInsights.finalVerdict.oneLineVerdict}
                    </h2>

                    <div className="flex flex-wrap gap-1.5">
                      {data.decisionInsights.strengthTags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-0.5 rounded-full bg-[#EDF1FF] border border-[#C4D2FF] text-xs font-extrabold text-[#0038FF]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* 3 Concrete Synthesized Reasons */}
                  {data.decisionInsights.finalVerdict.whyRecommended.length > 0 && (
                    <div className="p-4 rounded-[14px] bg-white border border-[#E2E5EE] space-y-2">
                      <div className="text-xs font-black text-[#111111] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#0038FF]" aria-hidden="true" />
                        <span>AI가 추천하는 핵심 이유 정리</span>
                      </div>
                      <ol className="space-y-1.5">
                        {data.decisionInsights.finalVerdict.whyRecommended.map((reason, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-[13px] text-[#262626] leading-[1.58] font-medium break-keep"
                          >
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#EDF1FF] text-[#0038FF] text-[11px] font-black shrink-0 mt-0.5 tabular-nums">
                              {idx + 1}
                            </span>
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Balanced Two-Column Guidance: Recommended For vs Watch Out */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-[14px] bg-[#ECFDF5]/75 border border-[#A7F3D0] space-y-1">
                      <div className="text-xs font-black text-[#059669]">
                        이런 분께 특히 잘 맞아요
                      </div>
                      <p className="text-xs sm:text-[13px] text-[#14532D] leading-[1.55] font-medium break-keep">
                        {data.decisionInsights.finalVerdict.recommendedFor}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-[14px] bg-[#FFFBEB]/85 border border-[#FDE68A] space-y-1">
                      <div className="text-xs font-black text-[#B45309]">
                        선택 전 함께 고려할 점
                      </div>
                      <p className="text-xs sm:text-[13px] text-[#78350F] leading-[1.55] font-medium break-keep">
                        {data.decisionInsights.finalVerdict.watchOut}
                      </p>
                    </div>
                  </div>

                  {/* Single Consolidated Peer Comparison Chip Strip (Replaces 3 duplicate competitor blocks) */}
                  {peerBrands.length > 0 && (
                    <div className="pt-2.5 border-t border-[#E6E8EF] flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-[#52525B] mr-1">
                        함께 비교해 볼 경쟁 브랜드:
                      </span>
                      {peerBrands.map((peer) => (
                        <Link
                          key={peer.slug}
                          prefetch={false}
                          href={`/xray?brand=${encodeURIComponent(peer.slug)}`}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white border border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF] text-xs font-bold text-[#111111] transition-colors"
                        >
                          <span>{peer.name}</span>
                          {peer.count ? (
                            <span className="font-mono-code text-[10px] font-semibold text-[#5C6370]">
                              {peer.count}회
                            </span>
                          ) : null}
                          <span className="text-[11px] font-extrabold text-[#0038FF]">분석 →</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              </section>
            )}

            {/* Section 1.5: Full GenRank Coverage Hub (ALL Platforms, Data Sources, Brand Categories & Directory) */}
            <PlatformCoverageHub
              key={data.slug}
              data={data}
              supportCatalog={supportCatalog}
              onInspectEngine={handleInspectEngine}
              onSelectBrand={(brandSlug, categoryKey) => loadBrand(brandSlug, categoryKey)}
              onSelectBrandCategory={(categoryKey) => loadBrand(data.slug, categoryKey)}
            />

            {/* Section 2: Clean 2-Column Visual Summary (AI Mention Rates + 4-Week Rank Trend) */}
            <section
              aria-label="AI별 추천률 비교 및 주간 순위 변화"
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <Card className="lg:col-span-6 p-5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-[#111111]">
                      6개 AI 서비스별 추천률 비교
                    </h2>
                    <p className="text-xs text-[#5C6370] mt-0.5">
                      {data.summary.favoringEngine && (
                        <>
                          가장 호의적{" "}
                          <strong className="text-[#0038FF]">
                            {ENGINE_FRIENDLY_NAME[data.summary.favoringEngine]}
                          </strong>
                        </>
                      )}
                      {data.summary.weakestEngine &&
                        data.summary.weakestEngine !== data.summary.favoringEngine && (
                          <>
                            {" "}
                            · 보강 필요{" "}
                            <strong className="text-[#FF4D00]">
                              {ENGINE_FRIENDLY_NAME[data.summary.weakestEngine]}
                            </strong>
                          </>
                        )}
                    </p>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E2E5EE] text-[11px] font-bold text-[#52525B] tabular-nums"
                    title="각 AI의 4주 언급률에 대한 Wilson 95% 신뢰구간 폭을 절반으로 나눠 평균한 값입니다."
                  >
                    95% 구간 평균 반폭 {data.summary.ciBandWidth}%p
                  </span>
                </div>
                <ChartSlot height="h-[265px]">
                  <ConfidenceIntervalChart engines={data.engines} brand={data.brand} />
                </ChartSlot>
              </Card>

              <Card className="lg:col-span-6 p-5 flex flex-col justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#111111]">
                    최근 4주 순위 흐름
                  </h2>
                  <p className="text-xs text-[#5C6370] mt-0.5">
                    &lsquo;{data.weeklyAttribution.trendCategoryName || data.categoryName}&rsquo; 분야 주간 AI 추천 순위 추이
                  </p>
                </div>

                {data.weeklyHistory.length > 0 ? (
                  <ChartSlot height="h-[210px]">
                    <WeeklyRankChart history={data.weeklyHistory} brand={data.brand} />
                  </ChartSlot>
                ) : (
                  <div className="h-[210px] flex items-center justify-center text-xs font-semibold text-[#5C6370] bg-[#FAF9F6] rounded-[12px]">
                    주간 변화 기록이 쌓이고 있습니다.
                  </div>
                )}

                <div className="p-3 rounded-[12px] bg-[#EDF1FF] border border-[#C4D2FF] text-xs font-semibold text-[#111111] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0038FF] shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="break-keep">{data.weeklyAttribution.summaryText}</span>
                </div>
              </Card>
            </section>

            {/* Section 3: Tabbed Deep-Dive Workspace (1 Detailed View at a Time -> Zero Scroll Fatigue) */}
            <section
              id="xray-deep-dive"
              aria-label="상세 근거, 출처 및 순위 개선 분석"
              className="space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-black font-display text-[#111111]">
                    상세 근거 · 출처 · 개선 분석
                  </h2>
                  <p className="text-xs text-[#5C6370]">
                    궁금한 항목만 탭으로 골라 깊게 확인해 보세요.
                  </p>
                </div>

                {/* 4 Accessible Segmented Tabs */}
                <div
                  role="tablist"
                  aria-label="상세 분석 보기 전환"
                  className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-[14px] bg-[#ECEEF4]/85 border border-[#D9DEE8]"
                >
                  {(
                    [
                      {
                        id: "answers",
                        label: "AI별 실제 답변 · 출처",
                        icon: MessageSquareText,
                        count: null,
                      },
                      {
                        id: "flow",
                        label: "추천 근거 흐름도",
                        icon: Network,
                        count: null,
                      },
                      {
                        id: "gaps",
                        label: "부족한 출처",
                        icon: GitCompareArrows,
                        count: data.citationGaps.length,
                      },
                      {
                        id: "geo",
                        label: "순위 개선 · 사이트 점검",
                        icon: ClipboardCheck,
                        count: data.geoPrescriptions.length,
                      },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeDetailTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`xray-tab-${tab.id}`}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        aria-controls={`xray-panel-${tab.id}`}
                        onClick={() => setActiveDetailTab(tab.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap",
                          active
                            ? "bg-white text-[#0038FF] shadow-[0_2px_8px_-2px_rgba(17,17,17,0.14)] ring-1 ring-[#C4D2FF]"
                            : "text-[#52525B] hover:text-[#111111] hover:bg-white/60"
                        )}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{tab.label}</span>
                        {tab.count !== null && tab.count > 0 && (
                          <span
                            className={cn(
                              "px-1.5 py-0.5 rounded-full text-[10px] font-mono-code font-black tabular-nums",
                              active
                                ? "bg-[#EDF1FF] text-[#0038FF]"
                                : "bg-white text-[#52525B]"
                            )}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab Panel 1 (Default): Per-AI Actual Answers & Cited Sources (2-Column Spacious Layout) */}
              {activeDetailTab === "answers" && (
                <Card
                  id="xray-panel-answers"
                  role="tabpanel"
                  aria-labelledby="xray-tab-answers"
                  className="overflow-hidden"
                >
                  {/* Engine Switcher Bar */}
                  <div
                    role="tablist"
                    aria-label="AI 서비스 선택"
                    className="px-4 py-3 bg-[#FAF9F6] border-b border-[#E6E8EF] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {data.engines
                        .filter((e) => e.available)
                        .slice(0, 6)
                        .map((eng) => {
                          const active = selectedEngine === eng.engine;
                          const color = ENGINE_LIGHT_COLOR[eng.engine];
                          return (
                            <button
                              key={eng.engine}
                              role="tab"
                              type="button"
                              aria-selected={active}
                              onClick={() => setSelectedEngine(eng.engine)}
                              className={cn(
                                "inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap border",
                                active
                                  ? "bg-[#111111] text-white border-[#111111]"
                                  : "bg-white text-[#3F4450] border-[#D4D8E2] hover:border-[#0038FF] hover:text-[#0038FF]"
                              )}
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                                aria-hidden="true"
                              />
                              <span>{ENGINE_FRIENDLY_NAME[eng.engine]}</span>
                              <span
                                className={cn(
                                  "font-mono-code text-[11px] tabular-nums",
                                  active ? "text-[#FFD400]" : "text-[#5C6370]"
                                )}
                              >
                                {eng.rank ? `${eng.rank}위` : `${eng.mentionRate}%`}
                              </span>
                            </button>
                          );
                        })}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#5C6370]">
                      <span>주 참고 채널</span>
                      <ChannelBadge channel={data.summary.topChannel} short />
                      <span className="font-mono-code font-bold text-[#111111] tabular-nums">
                        총 {data.summary.uniqueDomainCount}곳
                      </span>
                    </div>
                  </div>

                  {activeEngineData && (
                    <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                      {/* Left (7 Col): Prompt + Highlighted Answer */}
                      <div className="lg:col-span-7 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: ENGINE_LIGHT_COLOR[activeEngineData.engine] }}
                            />
                            <h3 className="text-sm font-black text-[#111111]">
                              {ENGINE_FRIENDLY_NAME[activeEngineData.engine]} 실제 추천 내용
                            </h3>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EDF1FF] font-mono-code text-xs font-bold text-[#0038FF] tabular-nums">
                            {activeEngineData.rank ? `${activeEngineData.rank}위 · ` : ""}
                            4주 추천률 {activeEngineData.mentionRate}%
                          </span>
                        </div>

                        {activeEngineReason && (
                          <div className="p-3.5 rounded-[12px] bg-[#EDF1FF]/70 border border-[#C4D2FF] text-xs font-bold text-[#111111] leading-relaxed break-keep">
                            <span className="text-[#0038FF] font-black mr-1.5">핵심 평가:</span>
                            {activeEngineReason.summary}
                          </div>
                        )}

                        <div className="p-3 rounded-[12px] bg-[#FAF9F6] border border-[#E6E8EF]">
                          <div className="text-[11px] font-extrabold text-[#5C6370] mb-1">
                            {activeEngineData.questionSlug ? (
                              <GenRankSource page="q" slug={activeEngineData.questionSlug} label="GenRank.com에서 질문과 답변 보기" />
                            ) : "관련 질문"}
                          </div>
                          <p className="text-[13px] font-bold text-[#111111] leading-snug">
                            &ldquo;{activeEngineData.promptText}&rdquo;
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#5C6370]">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-extrabold",
                                isSyntheticSummary
                                  ? "bg-[#FFF8CC] text-[#854D0E]"
                                  : "bg-[#EDF1FF] text-[#0038FF]"
                              )}
                            >
                              {isSyntheticSummary ? "4주 집계 요약" : "실제 AI 답변 원문"}
                            </span>
                            <span className="flex items-center gap-2.5">
                              <span className="text-[#0038FF]">● {data.brand}</span>
                              <span className="text-[#FF4D00]">● {data.competitorBrand}</span>
                            </span>
                          </div>
                          <div className="p-4 rounded-[12px] bg-white border-[1.5px] border-[#E2E5EE] text-[13px] leading-[1.7] text-[#262626] max-h-[290px] overflow-y-auto whitespace-pre-wrap break-keep">
                            {tokenizeEvidenceText(
                              cleanedAnswer,
                              data.brand,
                              data.competitorBrand
                            ).map((seg, i) =>
                              seg.kind === "brand" ? (
                                <mark
                                  key={i}
                                  className="bg-[#EDF1FF] text-[#0038FF] font-bold px-1 rounded-[4px] border-b-2 border-[#0038FF]"
                                >
                                  {seg.text}
                                </mark>
                              ) : seg.kind === "competitor" ? (
                                <mark
                                  key={i}
                                  className="bg-[#FFF0EA] text-[#D93E00] font-bold px-1 rounded-[4px] border-b-2 border-[#FF4D00]"
                                >
                                  {seg.text}
                                </mark>
                              ) : (
                                <React.Fragment key={i}>{seg.text}</React.Fragment>
                              )
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right (5 Col): Cited Source Links */}
                      <div className="lg:col-span-5 space-y-3 lg:border-l lg:border-[#ECEEF4] lg:pl-5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-black text-[#111111]">
                            {isSyntheticSummary ? "집계에 포함된 참고 사이트" : "이 답변에서 참고한 사이트"} ({activeEngineData.citations.length}곳)
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveDetailTab("flow")}
                            className="text-[11px] font-extrabold text-[#0038FF] hover:underline cursor-pointer"
                          >
                            흐름도로 보기 →
                          </button>
                        </div>

                        {activeEngineData.citations.length > 0 ? (
                          <div className="space-y-2">
                            {activeEngineData.citations.slice(0, 6).map((cit, idx) => (
                              <a
                                key={`${cit.url}-${idx}`}
                                href={cit.url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="flex items-center justify-between gap-2.5 p-3 rounded-[12px] bg-[#FAF9F6] border border-[#E6E8EF] hover:border-[#0038FF] hover:bg-[#F5F8FF] transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#111111] truncate">
                                    {cit.title}
                                  </div>
                                  <div className="text-[11px] font-mono-code text-[#5C6370] truncate mt-0.5">
                                    {formatDomainDisplay(cit.domain)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <ChannelBadge channel={cit.channel} short />
                                  <ExternalLink className="w-3.5 h-3.5 text-[#5C6370]" aria-hidden="true" />
                                </div>
                              </a>
                            ))}
                          </div>
                        ) : (
                          <div className="p-6 rounded-[12px] bg-[#FAF9F6] border border-[#E6E8EF] text-center text-xs font-semibold text-[#5C6370]">
                            이 AI 답변에는 개별 출처 링크가 포함되지 않았습니다. 다른 AI 탭을 눌러 출처를 확인해 보세요.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* Tab Panel 2: Full-Width 12-Col Interactive Citation Flow Graph */}
              {activeDetailTab === "flow" && (
                <Card
                  id="xray-panel-flow"
                  role="tabpanel"
                  aria-labelledby="xray-tab-flow"
                  className="overflow-hidden"
                >
                  <CitationFlowGraph
                    engines={data.engines}
                    selectedEngine={selectedEngine}
                    onSelectEngine={(eng) => setSelectedEngine(eng)}
                  />
                  <div className="px-4 py-2.5 bg-[#FAF9F6] border-t border-[#E6E8EF] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#5C6370] font-medium">
                      현재 선택된 AI:{" "}
                      <strong className="text-[#111111]">
                        {ENGINE_FRIENDLY_NAME[selectedEngine]}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveDetailTab("answers")}
                      className="font-extrabold text-[#0038FF] hover:underline cursor-pointer"
                    >
                      {ENGINE_FRIENDLY_NAME[selectedEngine]} 실제 답변 원문 보기 →
                    </button>
                  </div>
                </Card>
              )}

              {/* Tab Panel 3: Competitor Citation Gap Table (Full Width) */}
              {activeDetailTab === "gaps" && (
                <Card
                  id="xray-panel-gaps"
                  role="tabpanel"
                  aria-labelledby="xray-tab-gaps"
                  className="p-5 sm:p-6 space-y-4"
                >
                  <div>
                    <h3 className="text-base font-extrabold text-[#111111]">
                      두 브랜드의 인용 출처 비교
                    </h3>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      {data.citationGaps.length > 0 && (
                        <>수집된 출처 중 <strong>{data.competitorBrand}</strong> 관련 답변에서 <strong>{data.brand}</strong>보다 더 많이 인용된 사이트입니다.
                        목록에 없는 사이트의 실제 인용 횟수는 알 수 없습니다.{" "}
                        <GenRankSource page="e" slug={data.competitorSlug} label="비교 브랜드 원문" /></>
                      )}
                    </p>
                  </div>
                  <CitationGapTable
                    gaps={data.citationGaps}
                    brand={data.brand}
                    competitorBrand={data.competitorBrand}
                  />
                </Card>
              )}

              {/* Tab Panel 4: Marketer / Brand Owner Toolkit (GEO Checklist + Official Site AI Readiness Audit) */}
              {activeDetailTab === "geo" && (
                <Card
                  id="xray-panel-geo"
                  role="tabpanel"
                  aria-labelledby="xray-tab-geo"
                  className="p-5 sm:p-6 space-y-5"
                >
                  {/* Site Technical Readiness Strip (Moved out of Consumer Header) */}
                  {data.siteAudit && (
                    <div className="p-4 rounded-[14px] bg-[#FAF9F6] border border-[#E2E5EE] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs">
                        <Globe className="w-4 h-4 text-[#0038FF] shrink-0" aria-hidden="true" />
                        <span className="font-extrabold text-[#111111]">
                          공식 사이트 AI 검색 준비 상태
                        </span>
                        <span className="font-mono-code font-bold text-[#52525B]">
                          {formatDomainDisplay(data.siteAudit.host)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-full text-[11px] font-bold",
                            data.siteAudit.robots === "found"
                              ? "bg-[#ECFDF5] text-[#059669]"
                              : "bg-[#FEF2F2] text-[#DC2626]"
                          )}
                        >
                          robots.txt: {data.siteAudit.robots === "found" ? "AI 검색 허용됨" : "크롤링 점검 필요"}
                        </span>
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-full text-[11px] font-bold",
                            data.siteAudit.llmsTxt
                              ? "bg-[#ECFDF5] text-[#059669]"
                              : "bg-[#FFF8CC] text-[#854D0E]"
                          )}
                        >
                          AI 안내파일(llms.txt): {data.siteAudit.llmsTxt ? "등록됨" : "미등록"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Prioritized GEO Checklist in Clean 3-Col Grid */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-[#111111]">
                          AI 추천 순위 높이기 체크리스트
                        </h3>
                        <p className="text-xs text-[#5C6370] mt-0.5">
                          실측 데이터를 바탕으로 정리한 브랜드 담당자·마케터용 우선 개선 과제입니다.
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleCopyText(
                            "all",
                            data.geoPrescriptions
                              .map(
                                (p, i) =>
                                  `${i + 1}. [우선순위 ${p.priority}] ${p.title}\n- ${p.actionDetail}`
                              )
                              .join("\n\n")
                          )
                        }
                      >
                        {copiedId === "all" ? (
                          <Check className="w-3.5 h-3.5 text-[#059669]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        전체 복사
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                      {data.geoPrescriptions.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-[14px] bg-[#FAF9F6] border border-[#E2E5EE] flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold",
                                  item.priority === 1
                                    ? "bg-[#FFF0EA] text-[#FF4D00] border border-[#FFCBB5]"
                                    : item.priority === 2
                                      ? "bg-[#FFF8CC] text-[#854D0E] border border-[#FDE047]"
                                      : "bg-[#EDF1FF] text-[#0038FF] border border-[#C4D2FF]"
                                )}
                              >
                                {item.priority === 1 ? (
                                  <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                )}
                                우선 {item.priority} · {CHANNEL_META[item.channel].shortLabel}
                              </span>
                              <span className="font-mono-code text-[11px] font-semibold text-[#5C6370]">
                                {item.metricBasis}
                              </span>
                            </div>
                            <h4 className="text-sm font-extrabold text-[#111111] break-keep">
                              {item.title}
                            </h4>
                            <p className="text-xs text-[#3F4450] leading-relaxed break-keep">
                              {item.actionDetail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              )}
            </section>

            {/* Share Modal */}
            <ShareModal
              open={shareOpen}
              onClose={() => setShareOpen(false)}
              title={`${data.brand} AI 추천 성적표 공유`}
              sharePath={`/xray?brand=${encodeURIComponent(data.slug)}`}
              ogImageUrl={`/api/og/brand?brand=${encodeURIComponent(data.slug)}&v=2`}
              shareText={`${data.brand}의 6개 AI 추천 성적표: 종합 등급 ${data.summary.grade}, 의견 일치도 ${data.summary.consensusScore}/100! CiteRay에서 실제 추천 근거를 확인해 보세요.`}
            />
          </>
        )}
      </div>
    </div>
  );
}
