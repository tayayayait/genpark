"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import {
  KOREAN_PROVINCES,
  getAdminDistrictBySlug,
  getDistrictsByProvince,
  searchAllKoreanAdminDistricts,
  type KoreanAdminDistrict,
  type ProvinceCode,
} from "@/domain/korea-admin-regions";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface RegionPickerModalProps {
  open: boolean;
  onClose: () => void;
  currentSlug: string;
  currentIndustryName: string;
  initialProvince: ProvinceCode;
  publishedGenrankSlugs: Set<string>;
  recentSlugs: string[];
  locatingGps: boolean;
  onSelectDistrict: (slug: string) => void;
  onFindMyLocation: () => void;
}

export function RegionPickerModal({
  open,
  onClose,
  currentSlug,
  currentIndustryName,
  initialProvince,
  publishedGenrankSlugs,
  recentSlugs,
  locatingGps,
  onSelectDistrict,
  onFindMyLocation,
}: RegionPickerModalProps) {
  const [selectedProv, setSelectedProv] = useState<ProvinceCode>(initialProvince);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const leftListRef = useRef<HTMLDivElement | null>(null);
  const rightListRef = useRef<HTMLDivElement | null>(null);
  const searchListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedProv(initialProvince);
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open, initialProvince]);

  // Reset right-pane scroll cleanly when switching 시·도
  useEffect(() => {
    if (rightListRef.current) {
      rightListRef.current.scrollTop = 0;
    }
  }, [selectedProv]);

  // Bulletproof cross-browser body scroll lock (prevents background scroll on desktop Chrome/WebView & iOS)
  useEffect(() => {
    if (!open) return;
    const savedScrollY = window.scrollY;
    const prevBodyPosition = document.body.style.position;
    const prevBodyTop = document.body.style.top;
    const prevBodyLeft = document.body.style.left;
    const prevBodyRight = document.body.style.right;
    const prevBodyWidth = document.body.style.width;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPaddingRight = document.body.style.paddingRight;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    const prevHtmlScrollBehavior = document.documentElement.style.scrollBehavior;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.position = "fixed";
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.position = prevBodyPosition;
      document.body.style.top = prevBodyTop;
      document.body.style.left = prevBodyLeft;
      document.body.style.right = prevBodyRight;
      document.body.style.width = prevBodyWidth;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.paddingRight = prevBodyPaddingRight;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      if (savedScrollY > 0) {
        document.documentElement.style.scrollBehavior = "auto";
        window.scrollTo(0, savedScrollY);
        document.documentElement.style.scrollBehavior = prevHtmlScrollBehavior;
      }
    };
  }, [open]);

  // Non-passive wheel boundary guard: independent scroll inside list panes only; block backdrop & overscroll chaining
  useEffect(() => {
    if (!open) return;
    const overlay = overlayRef.current;
    if (!overlay) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as Node | null;
      const panes = [leftListRef.current, rightListRef.current, searchListRef.current].filter(
        (el): el is HTMLDivElement => Boolean(el)
      );
      const activePane = target ? panes.find((pane) => pane.contains(target)) : null;

      if (!activePane) {
        e.preventDefault();
        return;
      }

      const maxScrollTop = activePane.scrollHeight - activePane.clientHeight;
      if (maxScrollTop <= 1) {
        e.preventDefault();
        return;
      }

      const atTop = activePane.scrollTop <= 0;
      const atBottom = activePane.scrollTop >= maxScrollTop - 1;
      if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) {
        e.preventDefault();
      }
    };

    overlay.addEventListener("wheel", handleWheel, { passive: false });
    return () => overlay.removeEventListener("wheel", handleWheel);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Strictly show ONLY GenRank-published regions for the currently selected industry
  const hasPublishedSet = publishedGenrankSlugs.size > 0;

  const getPublishedDistrictsForProv = (code: ProvinceCode): KoreanAdminDistrict[] => {
    const all = getDistrictsByProvince(code);
    if (!hasPublishedSet) return all;
    return all.filter((d) => publishedGenrankSlugs.has(d.genrankSlug));
  };

  const totalSupportedCount = useMemo(
    () =>
      KOREAN_PROVINCES.reduce(
        (sum, p) => sum + getPublishedDistrictsForProv(p.code).length,
        0
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [publishedGenrankSlugs]
  );

  const searchHits = useMemo(
    () =>
      query.trim()
        ? searchAllKoreanAdminDistricts(query, 18, hasPublishedSet ? publishedGenrankSlugs : undefined)
        : [],
    [query, hasPublishedSet, publishedGenrankSlugs]
  );

  const districtsInProv = useMemo(
    () => getPublishedDistrictsForProv(selectedProv),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedProv, publishedGenrankSlugs]
  );

  const recentDistricts = useMemo(
    () =>
      recentSlugs
        .map((s) => getAdminDistrictBySlug(s))
        .filter((d): d is KoreanAdminDistrict =>
          Boolean(d && (!hasPublishedSet || publishedGenrankSlugs.has(d.genrankSlug)))
        ),
    [recentSlugs, hasPublishedSet, publishedGenrankSlugs]
  );

  const activeProvMeta =
    KOREAN_PROVINCES.find((p) => p.code === selectedProv) || KOREAN_PROVINCES[0];

  if (!open) return null;

  const pick = (slug: string) => {
    onSelectDistrict(slug);
    onClose();
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[1200] bg-[rgba(17,17,17,0.52)] backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overscroll-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="지원 지역 선택"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] h-[min(640px,86vh)] flex flex-col rounded-[22px] bg-white border-[1.5px] border-[#CFD5E2] shadow-2xl overflow-hidden overscroll-contain"
      >
        {/* Fixed Modal Header */}
        <div className="shrink-0 px-5 py-4 border-b border-[#ECEEF4] flex items-center justify-between gap-3 bg-[#FAF9F6]">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#0038FF]" aria-hidden="true" />
            <div>
              <h2 className="text-base sm:text-lg font-black font-display text-[#111111]">
                어디로 가시나요?
              </h2>
              <p className="text-xs text-[#5C6370] font-medium">
                GenRank AI가 직접 측정하는 전국 17개 시·도 · {currentIndustryName} {totalSupportedCount}개 지원 지역
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="지역 선택 닫기">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Fixed Instant Search + GPS + Recent Row */}
        <div className="shrink-0 px-5 py-3.5 border-b border-[#ECEEF4] space-y-2.5 bg-white">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#0038FF] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="지원 지역 또는 상권 검색"
                placeholder="지원 지역·상권 검색 (예: 강남, 구미, 분당, 둔산, 서면, 홍대)"
                className="w-full h-11 pl-10 pr-9 rounded-[12px] bg-[#FAF9F6] border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] focus:bg-white text-sm font-semibold text-[#111111] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="검색어 지우기"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C8391] hover:text-[#111111] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onFindMyLocation();
                onClose();
              }}
              disabled={locatingGps}
              className="h-11 px-4 rounded-[12px] bg-[#111111] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#0038FF] transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              {locatingGps ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="w-4 h-4 text-[#FFD400]" aria-hidden="true" />
              )}
              내 주변 자동 찾기
            </button>
          </div>

          {recentDistricts.length > 0 && !query.trim() && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5C6370]">
                <Clock className="w-3 h-3" aria-hidden="true" />
                최근 본 동네:
              </span>
              {recentDistricts.map((d) => (
                <button
                  key={`modal-recent-${d.slug}`}
                  type="button"
                  onClick={() => pick(d.slug)}
                  className={cn(
                    "h-7 px-2.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors",
                    d.slug === currentSlug
                      ? "bg-[#EDF1FF] border-[#0038FF] text-[#0038FF]"
                      : "bg-[#FAF9F6] border-[#D9DEE8] text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF]"
                  )}
                >
                  {d.displayName}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Body: Either Search Results OR Independent 2-Column 17-Province -> GenRank Supported Regions */}
        {query.trim() ? (
          <div
            ref={searchListRef}
            aria-label="지역 검색 결과 목록"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-1.5"
          >
            {searchHits.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-bold text-[#111111]">
                  &lsquo;{query}&rsquo;는 현재 {currentIndustryName} AI 측정 지원 지역이 아닙니다
                </p>
                <p className="text-xs text-[#5C6370]">
                  구미, 포항, 강남, 분당, 해운대, 둔산, 청주, 전주 등 GenRank 지원 75개 주요 지역·상권으로 검색해 보세요.
                </p>
              </div>
            ) : (
              searchHits.map((d) => (
                <button
                  key={d.slug}
                  type="button"
                  onClick={() => pick(d.slug)}
                  className={cn(
                    "w-full text-left px-3.5 py-2.5 rounded-[12px] border flex items-center justify-between gap-3 cursor-pointer transition-colors",
                    d.slug === currentSlug
                      ? "bg-[#EDF1FF] border-[#0038FF]"
                      : "bg-white border-[#ECEEF4] hover:border-[#0038FF] hover:bg-[#FAF9F6]"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#111111] truncate">
                      {d.displayName}
                    </div>
                    <div className="text-xs text-[#5C6370] truncate mt-0.5">
                      {d.provinceName}
                      {d.commercialDistricts?.length
                        ? ` · ${d.commercialDistricts.slice(0, 4).join(", ")}`
                        : ""}
                    </div>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#ECFDF5] text-[#059669]">
                    AI 직접 측정
                  </span>
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {/* Left Column: 17 Provinces (Independent Scroll) */}
            <div
              ref={leftListRef}
              aria-label="시·도 목록"
              className="w-[34%] sm:w-[190px] shrink-0 h-full border-r border-[#ECEEF4] overflow-y-auto overscroll-contain bg-[#FAF9F6] p-2 space-y-0.5"
            >
              {KOREAN_PROVINCES.map((prov) => {
                const count = getPublishedDistrictsForProv(prov.code).length;
                if (count === 0) return null;
                const isActive = selectedProv === prov.code;
                return (
                  <button
                    key={prov.code}
                    type="button"
                    onClick={() => setSelectedProv(prov.code)}
                    className={cn(
                      "w-full text-left px-3 py-2.5 rounded-[10px] text-xs sm:text-[13px] font-extrabold cursor-pointer transition-colors flex items-center justify-between",
                      isActive
                        ? "bg-[#0038FF] text-white shadow-xs"
                        : "text-[#3F4450] hover:bg-white hover:text-[#0038FF]"
                    )}
                  >
                    <span>{prov.shortName}</span>
                    <span
                      className={cn(
                        "text-[10px] font-mono-code",
                        isActive ? "text-white/80" : "text-[#94A3B8]"
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Column: GenRank Supported Regions in Selected Province (Independent Scroll) */}
            <div
              ref={rightListRef}
              aria-label="시·군·구 목록"
              className="flex-1 min-w-0 h-full overflow-y-auto overscroll-contain bg-white"
            >
              <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-3.5 pt-3.5 pb-2.5 border-b border-[#F1F2F6] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#111111]">
                  {activeProvMeta.name} ({districtsInProv.length}개 지원 지역)
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#059669]">
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" aria-hidden="true" />
                  GenRank AI 실측 데이터 제공
                </span>
              </div>

              <div className="p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {districtsInProv.map((d) => {
                  const isSelected = d.slug === currentSlug;
                  const subHub =
                    d.commercialDistricts?.[0] &&
                    !d.isProvinceAll &&
                    !d.commercialDistricts[0].startsWith(
                      d.name.replace(/\s*\([^)]*\)/g, "").replace(/(시|군|구)$/, "")
                    )
                      ? d.commercialDistricts.slice(0, 2).join("·")
                      : null;

                  return (
                    <button
                      key={d.slug}
                      type="button"
                      onClick={() => pick(d.slug)}
                      className={cn(
                        "text-left px-3 py-2.5 rounded-[12px] border cursor-pointer transition-all",
                        isSelected
                          ? "bg-[#0038FF] border-[#0038FF] text-white shadow-sm"
                          : "bg-white border-[#D4D8E2] text-[#111111] hover:border-[#0038FF] hover:bg-[#EDF1FF]/40"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs sm:text-[13px] font-extrabold truncate">
                          {d.name}
                        </span>
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full shrink-0",
                            isSelected ? "bg-[#FFD400]" : "bg-[#16A34A]"
                          )}
                          aria-hidden="true"
                        />
                      </div>
                      {subHub && (
                        <div
                          className={cn(
                            "text-[10px] font-medium truncate mt-0.5",
                            isSelected ? "text-white/80" : "text-[#7C8391]"
                          )}
                        >
                          {subHub}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
