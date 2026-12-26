"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Search,
  TrendingUp,
} from "lucide-react";
import { Button, Card, ChannelBadge, DeltaBadge } from "@/components/ui/primitives";
import { GenRankSource } from "@/components/ui/GenRankSource";
import {
  Chrome3DMapPin,
  Chrome3DSphere,
  Chrome3DXRayLens,
  HeroChrome3DShowcase,
} from "@/components/ui/Chrome3DIcons";
import type { CitationChannel } from "@/domain/types";
import { resolveSmartSearchDestination } from "@/domain/korea-admin-regions";
import { formatDomainDisplay, sanitizeSearchQuery } from "@/lib/utils";

interface HomeDashboardProps {
  data: {
    stats: {
      activeEngines: number;
      activeRegions: number;
      totalCategories: number;
      weeklyQuestions: number;
      latestEdition: string;
      methodologyVersion: string;
    };
    featuredBrands: Array<{
      slug: string;
      name: string;
      categoryKey: string;
      categoryName: string;
      rank: number | null;
      mentionRate: number;
    }>;
    tickerItems: Array<{
      slug: string;
      brand: string;
      category: string;
      rank: number;
      delta: number | null;
      tag: string;
    }>;
    topSourceDomains: Array<{
      domain: string;
      channel: CitationChannel;
      responses: number;
    }>;
    showcaseQuestion: {
      slug: string;
      text: string;
      summary: string;
    };
  };
}

const QUICK_TRY_CHIPS = [
  { label: "토스 분석하기", href: "/xray?brand=%ED%86%A0%EC%8A%A4", accent: "blue" as const },
  {
    label: "우리 동네 업소 지도 (전국 17개 시·도)",
    href: "/map",
    accent: "yellow" as const,
  },
  { label: "기아 EV3 분석하기", href: "/xray?brand=%EA%B8%B0%EC%95%84-ev3", accent: "orange" as const },
];

const NATIONWIDE_QUICK_REGIONS = [
  { label: "서울 강남", slug: "seoul-gangnam" },
  { label: "경기 분당", slug: "gg-bundang" },
  { label: "부산 해운대", slug: "busan-haeundae" },
  { label: "대구 수성", slug: "daegu-suseong" },
  { label: "경북 구미", slug: "gumi" },
  { label: "대전", slug: "daejeon" },
  { label: "광주 상무", slug: "gwangju-sangmu" },
  { label: "전북 전주", slug: "jeonju" },
  { label: "강원 원주", slug: "wonju" },
  { label: "제주", slug: "jeju" },
];

export function HomeClient({ data }: HomeDashboardProps) {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, startTransition] = useTransition();

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const query = String(new FormData(e.currentTarget).get("query") || "");
    const cleaned = sanitizeSearchQuery(query);
    if (!cleaned) {
      setErrorMsg("궁금한 브랜드나 동네+업종을 입력해 주세요. (예: 토스, 구미 미용실, 강남 치과)");
      return;
    }
    if (query.trim().length > 50) {
      setErrorMsg("검색어는 최대 50자까지 입력할 수 있습니다.");
      return;
    }
    if (!/[가-힣a-zA-Z0-9]/.test(cleaned)) {
      setErrorMsg("한글, 영문 또는 숫자를 포함해 입력해 주세요.");
      return;
    }
    setErrorMsg(null);
    startTransition(() => router.push(resolveSmartSearchDestination(cleaned)));
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 pt-8 sm:pt-12 pb-10 space-y-12">
      {/* Studio Light Hero Section (Echoing Reference Visual Identity) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
        <div className="lg:col-span-7 space-y-6 text-left">
          {/* Top Metallic Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full chrome-pill text-xs font-extrabold text-[#111111]">
            <Chrome3DSphere variant="yellow" size={16} />
            <GenRankSource />
            <span>· {data.stats.latestEdition} 주간 집계</span>
          </div>

          {/* Bold Two-Tone Display Headline */}
          <h1 className="font-display font-black text-[34px] sm:text-[50px] xl:text-[56px] leading-[1.12] tracking-[-0.04em] text-[#111111]">
            AI는 왜 그 브랜드를
            <br />
            <span className="text-[#0038FF]">1위로 추천할까?</span>
          </h1>

          <p className="text-[15px] sm:text-[17px] text-[#3F4450] max-w-[600px] leading-[1.65] font-medium">
            브랜드를 검색해 <strong className="text-[#111111] font-extrabold">6개 AI의 실제 답변과 참고 사이트</strong>를 비교하세요.
            동네와 업종을 입력하면 지도에서 추천한 곳을 세 곳까지 골라 비교할 수 있어요.
          </p>

          {/* Primary Search Box with Chrome Frame & Glossy Orange CTA */}
          <form onSubmit={handleSearch} className="max-w-[620px]" noValidate>
            <label htmlFor="hero-brand-search" className="sr-only">
              분석할 브랜드 이름 입력
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-[18px] bg-white border-[2px] border-[#D4D8E2] shadow-[inset_0_1px_0_#FFFFFF,0_14px_30px_-14px_rgba(0,56,255,0.18)] focus-within:border-[#0038FF] transition-colors">
              <div className="flex items-center flex-1 px-3 gap-2.5 h-12">
                <Search className="w-5 h-5 text-[#0038FF] shrink-0" aria-hidden="true" />
                <input
                  id="hero-brand-search"
                  type="text"
                  name="query"
                  onChange={() => { if (errorMsg) setErrorMsg(null); }}
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? "hero-search-error" : undefined}
                  placeholder="브랜드 또는 동네와 업종 (토스, 강남 치과)"
                  className="w-full bg-transparent text-[15px] font-semibold text-[#111111] placeholder:text-[#7C8391] outline-none"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={submitting}
                className="sm:h-12 sm:px-7 rounded-[13px] text-[15px]"
              >
                분석 시작
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
            {errorMsg && (
              <p
                id="hero-search-error"
                role="alert"
                className="mt-2.5 flex items-center gap-1.5 text-xs font-bold text-[#DC2626] px-1"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                {errorMsg}
              </p>
            )}
          </form>

          {/* Clean 1-Row Quick Try Chips (44px accessible touch height) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-[#5C6370] mr-1">바로 체험해 보기:</span>
            {QUICK_TRY_CHIPS.map((chip) => (
              <Link
                key={chip.href}
                href={chip.href}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-white border-[1.5px] border-[#D9DEE8] shadow-[0_2px_6px_rgba(17,17,17,0.04)] hover:border-[#0038FF] hover:text-[#0038FF] text-xs sm:text-[13px] font-bold text-[#111111] transition-all"
              >
                <Chrome3DSphere variant={chip.accent} size={14} />
                <span>{chip.label}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Right 5-Col Volumetric 3D Chrome Studio Showcase */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <Card className="w-full p-6 sm:p-7 bg-gradient-to-br from-white via-[#FAF9F6] to-[#F1F4FF] overflow-hidden">
            <div className="flex flex-col items-center text-center gap-4">
              <HeroChrome3DShowcase className="max-w-[330px]" />

              {/* Instant Live Insight Preview inside Showcase */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                <Link
                  href="/map?industry=services-health-dental&region=seoul-gangnam"
                  className="p-3 rounded-[14px] bg-white border border-[#E2E5EE] hover:border-[#FF4D00] transition-colors"
                >
                  <div className="text-[11px] font-extrabold text-[#FF4D00]">
                    강남 치과 추천 결과
                  </div>
                  <div className="text-xs font-bold text-[#111111] mt-1">
                    {data.showcaseQuestion.text}
                  </div>
                  <div className="text-[11px] text-[#5C6370] mt-0.5">
                    {data.showcaseQuestion.summary}
                  </div>
                </Link>

                <Link
                  href="/xray?brand=%ED%86%A0%EC%8A%A4"
                  className="p-3 rounded-[14px] bg-white border border-[#E2E5EE] hover:border-[#0038FF] transition-colors"
                >
                  <div className="text-[11px] font-extrabold text-[#0038FF]">
                    브랜드 추천 근거 추적
                  </div>
                  <div className="text-xs font-bold text-[#111111] mt-1">
                    실제 AI 답변 + 출처 연결
                  </div>
                  <div className="text-[11px] text-[#5C6370] mt-0.5">
                    경쟁사만 노출된 사이트 발굴
                  </div>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* 3-Step First-Time User Quick Guide */}
      <section aria-label="3단계 사용 방법" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            step: "STEP 01",
            sphere: "blue" as const,
            title: "궁금한 브랜드나 우리 동네를 선택하세요",
            desc: "토스·올리브영 같은 브랜드부터 서울·부산·대구·대전·광주·구미·전주·원주·제주 등 전국 75개 동네 업소까지 바로 찾을 수 있어요.",
          },
          {
            step: "STEP 02",
            sphere: "orange" as const,
            title: "6개 AI가 왜 추천했는지 확인하세요",
            desc: "ChatGPT와 네이버 AI가 실제로 참고한 블로그·언론·공식 사이트를 그림으로 보여드려요.",
          },
          {
            step: "STEP 03",
            sphere: "yellow" as const,
            title: "핵심 추천 이유를 비교하고 카드로 공유하세요",
            desc: "브랜드와 우리 동네 업소의 실질 추천 이유를 한눈에 파악하고, 깔끔한 결과 카드를 팀·지인과 바로 공유해요.",
          },
        ].map((item) => (
          <Card key={item.step} className="p-5 flex items-start gap-3.5">
            <Chrome3DSphere variant={item.sphere} size={28} className="mt-0.5" />
            <div className="space-y-1">
              <div className="font-mono-code text-[11px] font-bold text-[#0038FF]">
                {item.step}
              </div>
              <h2 className="text-[15px] font-extrabold text-[#111111]">{item.title}</h2>
              <p className="text-xs text-[#52525B] leading-relaxed">{item.desc}</p>
            </div>
          </Card>
        ))}
      </section>

      {/* 2 Core Feature Modules Bento Grid with Custom 3D Volumetric Icons */}
      <section aria-label="주요 기능 둘러보기" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="text-xs font-extrabold text-[#0038FF]">WHAT YOU CAN DO</span>
            <h2 className="text-2xl sm:text-[28px] font-black font-display text-[#111111] mt-0.5">
              목적에 맞게 바로 시작해 보세요
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#5C6370] font-medium">
            로그인 없이 모든 기능을 무료로 바로 체험할 수 있습니다.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card 1: Citation X-Ray */}
          <Card interactive className="lg:col-span-6 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="inline-flex px-2.5 py-1 rounded-full bg-[#EDF1FF] text-[#0038FF] text-[11px] font-extrabold">
                    기능 01 · AI 추천 원인 분석
                  </span>
                  <h3 className="text-xl font-black font-display text-[#111111]">
                    AI가 참고한 출처와 답변 근거 추적
                  </h3>
                </div>
                <Chrome3DXRayLens size={62} />
              </div>

              <p className="text-sm text-[#3F4450] leading-relaxed">
                <strong className="text-[#111111]">AI 서비스 → 실제 답변 문장 → 참고한 사이트</strong>로
                이어지는 흐름을 한눈에 보여줍니다. 경쟁사는 추천받는데 우리 브랜드가 빠진 출처와 개선
                체크리스트까지 자동으로 정리해 드려요.
              </p>

              <div className="p-4 rounded-[14px] bg-[#FAF9F6] border border-[#E6E8EF] space-y-2.5">
                <div className="text-[11px] font-extrabold text-[#5C6370]">
                  실측 예시 · 한국 AI 답변에서 가장 많이 참고된 사이트 TOP 4
                </div>
                <div className="space-y-2">
                  {data.topSourceDomains.slice(0, 4).map((d) => (
                    <div key={d.domain} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-code font-bold text-[#111111] truncate">
                        {formatDomainDisplay(d.domain)}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <ChannelBadge channel={d.channel} short />
                        <span className="font-mono-code font-bold tabular-nums text-[#52525B]">
                          {d.responses.toLocaleString()}회
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <Link
              href="/xray?brand=%ED%86%A0%EC%8A%A4"
              className="inline-flex items-center justify-between px-5 h-12 rounded-[13px] glossy-btn-blue text-sm font-bold"
            >
              <span>토스(Toss) AI 추천 분석 보기</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </Card>

          {/* Card 2: 75-Region Local AI Map */}
          <Card interactive className="lg:col-span-6 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="inline-flex px-2.5 py-1 rounded-full bg-[#FFF0EA] text-[#FF4D00] text-[11px] font-extrabold">
                    기능 02 · 전국 17개 시·도 · 75개 주요 지역
                  </span>
                  <h3 className="text-xl font-black font-display text-[#111111]">
                    우리 동네에서 AI가 뽑은 1위 매장 찾기
                  </h3>
                </div>
                <Chrome3DMapPin size={62} />
              </div>

              <p className="text-sm text-[#3F4450] leading-relaxed">
                서울 25구부터 경기·인천·충청·강원·영남·호남·제주까지{" "}
                <strong className="text-[#FF4D00]">전국 17개 시·도 · 75개 주요 거점 · 8개 생활 업종</strong>
                (치과·피부과·한의원·정형외과·헬스장·미용실·카페·영어학원)을 네이버 지도와 실질 추천
                이유로 비교해 보세요.
              </p>

              <div className="p-4 rounded-[14px] bg-[#FAF9F6] border border-[#E6E8EF] space-y-2.5 text-xs">
                <div className="text-[11px] font-extrabold text-[#5C6370]">
                  전국 주요 권역 바로가기 (지도에서 내 주변 GPS 탐색 가능)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {NATIONWIDE_QUICK_REGIONS.map((reg) => (
                    <Link
                      key={reg.slug}
                      prefetch={false}
                      href={`/map?industry=services-health-dental&region=${encodeURIComponent(reg.slug)}`}
                      className="h-7 px-2.5 rounded-full bg-white border border-[#D4D8E2] hover:border-[#FF4D00] hover:text-[#FF4D00] inline-flex items-center font-bold text-[#111111] transition-colors"
                    >
                      {reg.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <Link
              href="/map"
              className="inline-flex items-center justify-between px-5 h-12 rounded-[13px] glossy-btn-orange text-sm font-bold"
            >
              <span>전국 17개 시·도 업소 지도 열기</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Featured Snapshot Brands Grid (Consistent Metrics + Fixed Mobile Wrapping) */}
      <section aria-label="인기 브랜드 바로 분석하기" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1">
          <div>
            <span className="text-xs font-extrabold text-[#FF4D00]">INSTANT ANALYSIS</span>
            <h2 className="text-xl sm:text-2xl font-black font-display text-[#111111] mt-0.5">
              지금 바로 분석해 볼 수 있는 인기 브랜드
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#5C6370]">
            카드를 클릭하면 6개 AI 분석 리포트가 즉시 열립니다
          </span>
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {data.featuredBrands.map((b) => (
            <Link
              key={b.slug}
              prefetch={false}
              href={`/xray?brand=${encodeURIComponent(b.slug)}`}
              className="p-4 rounded-[16px] chrome-card chrome-card-hover flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[15px] font-extrabold text-[#111111] leading-snug line-clamp-1">
                  {b.name}
                </span>
                {b.rank && (
                  <span className="px-2 py-0.5 rounded-full bg-[#EDF1FF] text-[#0038FF] font-mono-code text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0">
                    #{b.rank}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#ECEEF4] text-xs">
                <span className="text-[#5C6370] font-medium truncate">{b.categoryName}</span>
                <span className="font-mono-code font-bold text-[#111111] tabular-nums whitespace-nowrap shrink-0">
                  평균 {b.mentionRate}%
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Weekly Category Leaders Strip (Clean Pills, No Broken '― 0', No Ugly Scrollbar) */}
      <section aria-label="이번 주 주요 분야 추천 브랜드" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#52525B]">
            <TrendingUp className="w-4 h-4 text-[#0038FF]" aria-hidden="true" />
            <span>주요 분야 상위 브랜드 ({data.stats.latestEdition})</span>
          </div>
          <span className="text-[11px] text-[#5C6370] hidden sm:inline">
            클릭하여 상세 근거 확인 →
          </span>
        </div>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {data.tickerItems.map((item) => (
            <Link
              key={`${item.category}-${item.slug}`}
              prefetch={false}
              href={`/xray?brand=${encodeURIComponent(item.slug)}`}
              className="shrink-0 flex items-center gap-3 px-4 py-2.5 rounded-[14px] bg-white border-[1.5px] border-[#E2E5EE] hover:border-[#0038FF] transition-colors shadow-[0_2px_6px_rgba(17,17,17,0.03)]"
            >
              <span className="font-mono-code text-sm font-black text-[#0038FF] tabular-nums whitespace-nowrap">
                #{item.rank}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#111111] whitespace-nowrap">
                  {item.brand}
                </div>
                <div className="text-[11px] text-[#5C6370] whitespace-nowrap">{item.category}</div>
              </div>
              <DeltaBadge delta={item.delta} />
            </Link>
          ))}
        </div>
      </section>

      {/* Transparency 4-Col KPI Strip */}
      <section
        aria-label="데이터 커버리지 요약"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        {[
          {
            label: "비교 중인 AI 서비스",
            value: `${data.stats.activeEngines}개`,
            sub: "ChatGPT · 네이버 AI · Claude · Gemini 등",
            accent: "#0038FF",
          },
          {
            label: "전국 로컬 상권 지도",
            value: `${data.stats.activeRegions}개 지역`,
            sub: "서울 25구 · 경기·광역시·주요 시군구",
            accent: "#FF4D00",
          },
          {
            label: "매주 분석하는 질문 수",
            value: `${data.stats.weeklyQuestions.toLocaleString()}개`,
            sub: `${data.stats.totalCategories}개 한국어 분야 측정`,
            accent: "#111111",
          },
          {
            label: "데이터 기준일",
            value: data.stats.latestEdition,
            sub: "GenRank.com 한국어 주간 측정",
            accent: "#0038FF",
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-4 sm:p-5">
            <div className="text-xs font-bold text-[#5C6370]">{kpi.label}</div>
            <div
              className="text-2xl sm:text-[28px] font-black font-display tabular-nums mt-1.5"
              style={{ color: kpi.accent }}
            >
              {kpi.value}
            </div>
            <div className="text-[11px] font-medium text-[#5C6370] mt-1">{kpi.sub}</div>
          </Card>
        ))}
      </section>
    </div>
  );
}
