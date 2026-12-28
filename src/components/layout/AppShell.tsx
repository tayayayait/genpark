"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  Activity,
  PenLine,
  ArrowRight,
  Calendar,
  Layers,
  MapPin,
  Menu,
  ScanSearch,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { QuotaStatus } from "@/domain/types";
import { Button } from "@/components/ui/primitives";
import { Chrome3DBrandLogo, Chrome3DSearchEmpty } from "@/components/ui/Chrome3DIcons";

const NAV_ITEMS = [
  { href: "/", label: "문장 교정실", icon: PenLine },
  { href: "/xray", label: "브랜드 분석", icon: ScanSearch },
  { href: "/map", label: "우리 동네 지도", icon: MapPin },
] as const;

interface SearchResults {
  brands: Array<{ slug: string; name: string; subtitle: string; inSnapshot: boolean }>;
  categories: Array<{ key: string; name: string; brandsCount: number }>;
  regions: Array<{ slug: string; name: string; province: string }>;
}

function formatShortEdition(edition: string): string {
  const parts = edition.split("-");
  if (parts.length === 3) {
    return `${parts[1]}.${parts[2]} 기준`;
  }
  return `${edition} 기준`;
}

export function AppShell({
  quota,
  children,
}: {
  quota: QuotaStatus;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const proof = pathname === "/" || pathname.startsWith("/review/");
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quotaPopoverOpen, setQuotaPopoverOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<SearchResults>({
    brands: [],
    categories: [],
    regions: [],
  });
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Global keyboard shortcuts: Cmd/Ctrl+K or '/'
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
        return;
      }
      if (e.key === "/" && !cmdOpen) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (
          tag !== "input" &&
          tag !== "textarea" &&
          !(e.target as HTMLElement | null)?.isContentEditable
        ) {
          e.preventDefault();
          setCmdOpen(true);
        }
      }
      if (e.key === "Escape") {
        setCmdOpen(false);
        setQuotaPopoverOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cmdOpen]);

  // Show snapshot matches while a sparse result is being expanded by live search.
  useEffect(() => {
    if (!cmdOpen) return;
    const controller = new AbortController();
    const { signal } = controller;
    const url = `/api/search?q=${encodeURIComponent(searchQuery.trim())}`;
    let expansion: ReturnType<typeof setTimeout> | undefined;

    const search = async (local: boolean) => {
      try {
        const res = await fetch(local ? `${url}&scope=local` : url, { signal });
        if (!res.ok) throw new Error(`Search failed (${res.status})`);
        const json = (await res.json()) as SearchResults;
        if (signal.aborted) return;
        setResults(json);
        setHasSearched(true);
        if (local && res.headers.get("X-Search-Expand") === "1") {
          const hasMatches = json.brands.length + json.categories.length + json.regions.length > 0;
          setSearching(!hasMatches);
          expansion = setTimeout(() => void search(false), hasMatches ? 250 : 100);
          return;
        }
      } catch {
        if (signal.aborted) return;
        if (local) {
          setResults({ brands: [], categories: [], regions: [] });
          setHasSearched(true);
        }
      }
      setSearching(false);
    };
    setSearching(true);
    const timer = setTimeout(() => void search(true), searchQuery.trim() ? 120 : 0);

    return () => {
      clearTimeout(timer);
      clearTimeout(expansion);
      controller.abort();
    };
  }, [cmdOpen, searchQuery]);

  const navigateAndClose = (href: string) => {
    setCmdOpen(false);
    setMobileMenuOpen(false);
    setQuotaPopoverOpen(false);
    router.push(href);
  };

  const trimmedQuery = searchQuery.trim();
  const isEmptyResult =
    !searching &&
    hasSearched &&
    results.brands.length === 0 &&
    results.regions.length === 0 &&
    results.categories.length === 0;

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">
        본문으로 바로가기
      </a>

      {!proof && <>
      {/* Brand and map navigation */}
      <header className="sticky top-0 z-40 h-[66px] bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E2E5EE]">
        <div className="max-w-[1380px] mx-auto h-full px-4 sm:px-6 xl:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-[#111111] hover:opacity-90 transition-opacity shrink-0"
            >
              <Chrome3DBrandLogo size={42} />
              <div className="flex items-baseline gap-1.5">
                <span className="text-[20px] font-black font-display tracking-[-0.04em]">
                  CiteRay
                </span>
                <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md bg-[#EDF1FF] text-[#0038FF] font-mono-code text-[10px] font-bold border border-[#C4D2FF]">
                  분석실
                </span>
              </div>
            </Link>

            <nav aria-label="주 메뉴" className="hidden lg:flex items-center gap-1 shrink-0">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex items-center gap-1.5 px-3 xl:px-3.5 h-10 rounded-[10px] text-[13px] xl:text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-150",
                      active
                        ? "text-[#0038FF] bg-[#EDF1FF] border border-[#C4D2FF]"
                        : "text-[#3F4450] hover:text-[#111111] hover:bg-[#F0EFEA]"
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Cmd+K Search Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="브랜드와 동네 빠른 검색 열기"
              className="inline-flex items-center justify-between h-10 w-10 md:w-[196px] xl:w-[236px] px-0 md:px-3.5 rounded-full bg-white border-[1.5px] border-[#D4D8E2] shadow-[inset_0_1px_0_#FFFFFF,0_2px_6px_rgba(17,17,17,0.04)] hover:border-[#0038FF] text-[#52525B] text-[13px] font-medium transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center justify-center md:justify-start w-full md:w-auto gap-2 truncate">
                <Search className="w-4 h-4 shrink-0 text-[#0038FF]" aria-hidden="true" />
                <span className="hidden md:inline truncate">브랜드·동네 검색...</span>
              </span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-[5px] bg-[#F3F4F8] border border-[#D4D8E2] font-mono-code text-[11px] font-semibold text-[#52525B]">
                ⌘K
              </kbd>
            </button>

            {/* Friendly Edition Status Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuotaPopoverOpen((p) => !p)}
                aria-expanded={quotaPopoverOpen}
                aria-label="데이터 기준일 및 수집 현황 보기"
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full chrome-pill text-xs font-bold text-[#111111] hover:border-[#0038FF] cursor-pointer whitespace-nowrap"
              >
                <span
                  className={cn(
                    "w-2 h-2 rounded-full shrink-0",
                    quota.mode === "live_hybrid"
                      ? "bg-[#16A34A]"
                      : quota.mode === "snapshot_only"
                        ? "bg-[#FF4D00]"
                        : "bg-[#0038FF]"
                  )}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">{quota.latestEdition} 기준</span>
                <span className="sm:hidden">{formatShortEdition(quota.latestEdition)}</span>
              </button>

              {quotaPopoverOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setQuotaPopoverOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="dialog"
                    aria-label="데이터 기준일 및 수집 현황"
                    className="absolute right-0 mt-2 w-[300px] p-4 rounded-[16px] bg-white border-[1.5px] border-[#D4D8E2] shadow-[0_20px_40px_-14px_rgba(17,17,17,0.2)] z-50 text-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#111111] flex items-center gap-1.5 text-[13px]">
                        <Calendar className="w-4 h-4 text-[#0038FF]" aria-hidden="true" />
                        주간 데이터 수집 현황
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] font-bold text-[11px]">
                        정상 운영 중
                      </span>
                    </div>
                    <p className="text-[12px] text-[#52525B] leading-relaxed">
                      GenRank.com에서 측정한 AI별 답변과 인용 출처를 비교합니다.
                    </p>
                    <div className="p-3 rounded-[12px] bg-[#FAF9F6] border border-[#E6E8EF] space-y-1.5 text-[#3F4450] tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-[#5C6370]">저장한 데이터 기준일</span>
                        <span className="font-bold text-[#111111]">{quota.latestEdition}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#5C6370]">조회 방식</span>
                        <span className="font-bold text-[#0038FF]">
                          {quota.mode === "live_hybrid"
                            ? "즉시 조회 + 실시간 탐색"
                            : quota.mode === "snapshot_only"
                              ? "저장된 주간 데이터"
                              : "주간 응답 저장본"}
                        </span>
                      </div>
                      {quota.mode !== "demo_offline" && <div className="flex justify-between">
                        <span className="text-[#5C6370]">오늘의 실시간 조회 여유</span>
                        <span className="font-mono-code font-semibold text-[#111111]">
                          {quota.dailyRemaining} / {quota.dailyLimit}회
                        </span>
                      </div>}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Mobile / Tablet menu toggle (>= 40px tap target) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((p) => !p)}
              aria-label={mobileMenuOpen ? "메뉴 닫기" : "메뉴 열기"}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] text-[#111111] hover:border-[#0038FF] cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Conditional Quota / Demo Banner */}
      {quota.mode !== "live_hybrid" && (
        <div
          role="status"
          className="bg-[#FFF8CC] border-b border-[#FDE047] px-4 py-2 text-center text-xs font-semibold text-[#713F12]"
        >
          {quota.mode === "demo_offline"
            ? `${quota.latestEdition} 기준으로 저장한 주간 자료입니다. ‘토스’ 또는 ‘강남 치과’를 검색해 보세요.`
            : `오늘의 실시간 추가 조회 한도를 보호하고 있습니다 (${quota.dailyRemaining}/${quota.dailyLimit}). 저장된 대표 브랜드와 지역 데이터는 바로 보실 수 있습니다.`}
        </div>
      )}

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-[66px] z-50 bg-[#FAF9F6] p-4 space-y-2.5 border-t border-[#E2E5EE] overflow-y-auto">
          <div className="text-xs font-bold text-[#5C6370] px-2 pt-1">메뉴 이동</div>
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => navigateAndClose(item.href)}
                className={cn(
                  "w-full flex items-center justify-between px-4 h-12 rounded-[14px] text-left text-[15px] font-bold border transition-colors cursor-pointer",
                  active
                    ? "bg-[#EDF1FF] text-[#0038FF] border-[#B8C9FF]"
                    : "bg-white text-[#111111] border-[#E2E5EE] hover:border-[#0038FF]"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {item.label}
                </span>
                <ArrowRight className="w-4 h-4 opacity-60" aria-hidden="true" />
              </button>
            );
          })}

          <div className="pt-3 border-t border-[#E2E5EE]">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => {
                setMobileMenuOpen(false);
                setCmdOpen(true);
              }}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              브랜드 · 동네 바로 검색하기
            </Button>
          </div>
        </div>
      )}

      </>}
      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      {/* Global Light Studio Footer */}
      {!proof && <footer className="mt-14 border-t border-[#E2E5EE] bg-white">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 text-xs text-[#52525B]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#111111] font-bold text-sm">
              <span>CiteRay</span>
              <span className="text-[#CBD5E1]">|</span>
              <span>
                데이터 출처:{" "}
                <a
                  href="https://www.genrank.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0038FF] hover:underline"
                >
                  GenRank.com
                </a>{" "}
                API v2 ({quota.latestEdition} 기준)
              </span>
            </div>
            <p className="text-[#5C6370] leading-relaxed">
              본 서비스의 브랜드 AI 추천 순위, 답변 원문 근거, 참고 출처 및 전국 75개 지역 데이터는 GenRank.com 공개 API를 기반으로 분석되었습니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-semibold text-[#3F4450]">
            <Link href="/xray" className="hover:text-[#0038FF] py-1">
              AI 추천 분석
            </Link>
            <Link href="/map" className="hover:text-[#0038FF] py-1">
              우리 동네 지도
            </Link>
            <a
              href="/api/health"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#0038FF] inline-flex items-center gap-1 py-1"
            >
              <Activity className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
              서비스 상태
            </a>
          </div>
        </div>
      </footer>}

      {/* Cmd+K Global Command Palette (Light Chrome Modal) */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-[60] bg-[rgba(17,17,17,0.52)] backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="브랜드, 카테고리, 지역 빠른 검색"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[620px] rounded-[20px] bg-white border-[1.5px] border-[#CFD5E2] overflow-hidden shadow-[0_24px_60px_-16px_rgba(17,17,17,0.32)]"
          >
            <Command shouldFilter={false} className="w-full">
              <div className="flex items-center px-4 h-14 border-b border-[#E6E8EF] gap-3">
                <Search className="w-5 h-5 text-[#0038FF] shrink-0" aria-hidden="true" />
                <Command.Input
                  autoFocus
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder="브랜드(토스, 유니클로) 또는 동네(강남, 분당, 제주) 검색..."
                  className="w-full bg-transparent text-[15px] font-medium text-[#111111] placeholder:text-[#717886] outline-none"
                />
                {trimmedQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="whitespace-nowrap shrink-0 text-xs font-bold text-[#5C6370] hover:text-[#111111] px-2.5 py-1 rounded-md hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    지우기
                  </button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setCmdOpen(false)}
                  aria-label="검색 창 닫기"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <Command.List className="max-h-[380px] overflow-y-auto p-2.5">
                {searching && (
                  <div className="px-3 py-4 text-xs font-semibold text-[#0038FF] flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#0038FF] animate-pulse" />
                    AI 추천 데이터를 찾고 있습니다...
                  </div>
                )}

                {!searching && results.brands.length > 0 && (
                  <Command.Group
                    heading={
                      <span className="px-2.5 py-1.5 block text-[11px] font-extrabold text-[#5C6370]">
                        브랜드 AI 추천 분석
                      </span>
                    }
                  >
                    {results.brands.map((b) => (
                      <Command.Item
                        key={b.slug}
                        value={b.slug}
                        onSelect={() => navigateAndClose(`/xray?brand=${encodeURIComponent(b.slug)}`)}
                        className="flex items-center justify-between px-3 py-2.5 rounded-[12px] text-sm text-[#111111] cursor-pointer aria-selected:bg-[#EDF1FF] hover:bg-[#F5F7FC]"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ScanSearch className="w-4 h-4 text-[#0038FF] shrink-0" aria-hidden="true" />
                          <span className="font-bold truncate">{b.name}</span>
                          <span className="text-xs text-[#5C6370] truncate">{b.subtitle}</span>
                        </span>
                        <span
                          className={cn(
                            "text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0",
                            b.inSnapshot
                              ? "bg-[#EDF1FF] text-[#0038FF]"
                              : "bg-[#FFF0EA] text-[#FF4D00]"
                          )}
                        >
                          {b.inSnapshot ? "바로 보기" : "실시간 분석"}
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {!searching && results.regions.length > 0 && (
                  <Command.Group
                    heading={
                      <span className="px-2.5 pt-2.5 pb-1.5 block text-[11px] font-extrabold text-[#5C6370]">
                        전국 75개 지역 우리 동네 지도
                      </span>
                    }
                  >
                    {results.regions.map((r) => (
                      <Command.Item
                        key={r.slug}
                        value={`region-${r.slug}`}
                        onSelect={() => navigateAndClose(`/map?region=${encodeURIComponent(r.slug)}`)}
                        className="flex items-center justify-between px-3 py-2.5 rounded-[12px] text-sm text-[#111111] cursor-pointer aria-selected:bg-[#FFF0EA] hover:bg-[#FFF8F5]"
                      >
                        <span className="flex items-center gap-2.5">
                          <MapPin className="w-4 h-4 text-[#FF4D00]" aria-hidden="true" />
                          <span className="font-bold">{r.name}</span>
                          <span className="text-xs text-[#5C6370]">{r.province}</span>
                        </span>
                        <span className="text-xs font-bold text-[#FF4D00]">지도 보기 →</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {!searching && results.categories.length > 0 && (
                  <Command.Group
                    heading={
                      <span className="px-2.5 pt-2.5 pb-1.5 block text-[11px] font-extrabold text-[#5C6370]">
                        업종 · 카테고리
                      </span>
                    }
                  >
                    {results.categories.map((c) => (
                      <Command.Item
                        key={c.key}
                        value={`cat-${c.key}`}
                        onSelect={() =>
                          navigateAndClose(`/xray?category=${encodeURIComponent(c.key)}`)
                        }
                        className="flex items-center justify-between px-3 py-2.5 rounded-[12px] text-sm text-[#111111] cursor-pointer aria-selected:bg-[#F3F4F6] hover:bg-[#F3F4F6]"
                      >
                        <span className="flex items-center gap-2.5">
                          <Layers className="w-4 h-4 text-[#6D28D9]" aria-hidden="true" />
                          <span className="font-semibold">{c.name}</span>
                        </span>
                        <span className="text-xs font-mono-code text-[#5C6370]">
                          {c.brandsCount.toLocaleString()}개 브랜드
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {isEmptyResult && (
                  <div className="py-8 px-4 flex flex-col items-center text-center gap-3">
                    <Chrome3DSearchEmpty size={52} />
                    <div>
                      <p className="text-sm font-bold text-[#111111]">
                        &lsquo;{trimmedQuery}&rsquo;에 대한 추천 목록이 없습니다
                      </p>
                      <p className="text-xs text-[#5C6370] mt-1">
                        직접 실시간 검색을 시도하거나 철자를 다시 확인해 보세요.
                      </p>
                    </div>
                    {trimmedQuery && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          navigateAndClose(`/xray?brand=${encodeURIComponent(trimmedQuery)}`)
                        }
                      >
                        &lsquo;{trimmedQuery}&rsquo; 실시간 AI 분석 시도 →
                      </Button>
                    )}
                  </div>
                )}
              </Command.List>

              <div className="px-4 py-2.5 border-t border-[#E6E8EF] bg-[#FAF9F6] flex items-center justify-between text-[11px] font-semibold text-[#5C6370]">
                <span>↑↓ 이동 · ↵ 선택 · ESC 닫기</span>
                <span>GenRank.com API v2</span>
              </div>
            </Command>
          </div>
        </div>
      )}
    </div>
  );
}
