"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Scale,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AiEngineId,
  CitationChannel,
  RecommendedPlace,
} from "@/domain/types";
import type { LocalMapView as MapPayload } from "@/infrastructure/genrank/repository";
import { AI_ENGINE_META, CHANNEL_META, CORE_ENGINE_IDS, LOCAL_INDUSTRIES } from "@/domain/types";
import {
  KOREAN_PROVINCES,
  buildFullRegionSearchQuery,
  findNearestAdminDistrict,
  formatDistrictButtonLabel,
  getAdminDistrictBySlug,
  searchAllKoreanAdminDistricts,
  type ProvinceCode,
} from "@/domain/korea-admin-regions";
import {
  Button,
  CHANNEL_LIGHT_STYLE,
  Card,
  ChannelBadge,
  ENGINE_FRIENDLY_NAME,
  ENGINE_LIGHT_COLOR,
  EngineBadge,
  SkeletonBox,
} from "@/components/ui/primitives";
import { Chrome3DMapPin, Chrome3DSphere } from "@/components/ui/Chrome3DIcons";
import { ShareModal } from "@/components/share/ShareModal";
import { GenRankSource } from "@/components/ui/GenRankSource";
import type { MapColorMode } from "@/components/map/KoreaTurfMap";
import { cn, formatDomainDisplay, withJosa } from "@/lib/utils";

const LocalPlaceLeafletMap = React.memo(
  dynamic(() => import("./LocalPlaceLeafletMap").then((m) => m.LocalPlaceLeafletMap), {
    ssr: false,
    loading: () => <SkeletonBox className="h-[580px] w-full" />,
  })
);

const KoreaTurfMap = dynamic(
  () => import("./KoreaTurfMap").then((m) => m.KoreaTurfMap),
  { loading: () => <SkeletonBox className="h-[560px] w-full" /> }
);
const RegionPickerModal = dynamic(() => import("./RegionPickerModal").then((m) => m.RegionPickerModal));

const RECENT_REGIONS_KEY = "citeray_recent_regions_v2";
const PAGE_SIZE = 12;

export function MapClient({ initialData }: { initialData: MapPayload }) {
  const [data, setData] = useState<MapPayload>(initialData);
  const [mapView, setMapView] = useState<"places" | "national">("places");
  const [colorMode, setColorMode] = useState<MapColorMode>("dispute");
  const initialAdminSlug =
    initialData.selectedRegion.requestedAdmin?.slug || initialData.selectedRegion.slug;
  const [activeProvince, setActiveProvince] = useState<ProvinceCode>(
    () =>
      (initialData.selectedRegion.requestedAdmin?.provinceCode as ProvinceCode) ||
      getAdminDistrictBySlug(initialAdminSlug)?.provinceCode ||
      "seoul"
  );
  const [regionPickerOpen, setRegionPickerOpen] = useState(false);
  const [commercialHubFilter, setCommercialHubFilter] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);
  const [locatingGps, setLocatingGps] = useState(false);
  const [regionFilter, setRegionFilter] = useState("");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(
    initialData.selectedRegion.recommendedPlaces?.[0]?.id || null
  );
  // Start collapsed so 2~3 crisp place cards scan effortlessly beside the map immediately
  const [expandedPlaceId, setExpandedPlaceId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [showRawBreakdown, setShowRawBreakdown] = useState(false);
  const [loadingRegion, setLoadingRegion] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const pendingRegion = useRef<AbortController | null>(null);

  useEffect(() => () => pendingRegion.current?.abort(), []);

  // Render verified and cached places first. Keep the current selection and filters
  // while the provider looks up any remaining coordinates.
  useEffect(() => {
    if (!data.pendingCoordinates) return;
    const controller = new AbortController();
    const slug = data.selectedRegion.requestedAdmin?.slug || data.selectedRegion.slug;
    const params = new URLSearchParams({ industry: data.industryKey, region: slug, view: "coordinates" });
    const complete = async () => {
      let region = data.selectedRegion;
      try {
        const res = await fetch(`/api/map?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Coordinate request failed (${res.status})`);
        const result = (await res.json()) as MapPayload["selectedRegion"];
        if (result.requestedAdmin?.slug === slug && result.industryKey === data.industryKey) {
          region = result;
        }
      } catch {
        if (controller.signal.aborted) return;
        toast.info("추가 위치를 확인하지 못해 현재 확인된 위치만 표시합니다.");
      }
      if (!controller.signal.aborted) {
        setData((current) =>
          current === data ? { ...current, selectedRegion: region, pendingCoordinates: false } : current
        );
      }
    };
    void complete();
    return () => controller.abort();
  }, [data]);

  // Remember user's recently visited hometowns (across all 229 sigungu) in localStorage
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_REGIONS_KEY) || "[]") as string[];
      const merged = [
        initialAdminSlug,
        ...saved.filter((s) => s !== initialAdminSlug),
      ].slice(0, 4);
      setRecentSlugs(merged);
      localStorage.setItem(RECENT_REGIONS_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
  }, [initialAdminSlug]);

  const recordRecentRegion = (slug: string) => {
    setRecentSlugs((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 4);
      try {
        localStorage.setItem(RECENT_REGIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const fetchRegionOrIndustry = async (nextIndustry: string, nextRegionSlug: string) => {
    pendingRegion.current?.abort();
    const controller = new AbortController();
    pendingRegion.current = controller;
    setLoadingRegion(true);
    const nextUrl = `/map?industry=${encodeURIComponent(nextIndustry)}&region=${encodeURIComponent(nextRegionSlug)}`;
    try {
      const res = await fetch(`/api${nextUrl}&view=map`, { signal: controller.signal });
      if (!res.ok) throw new Error(`Map request failed (${res.status})`);
      const json = (await res.json()) as MapPayload;
      if (!controller.signal.aborted) {
        window.history.replaceState(null, "", nextUrl);
        setData(json);
        const resolvedAdmin = json.selectedRegion.requestedAdmin;
        const resolvedSlug = resolvedAdmin?.slug || json.selectedRegion.slug;
        const nextProv =
          (resolvedAdmin?.provinceCode as ProvinceCode) ||
          getAdminDistrictBySlug(resolvedSlug)?.provinceCode ||
          "seoul";
        setActiveProvince(nextProv);
        setCommercialHubFilter(null);
        setVisibleCount(PAGE_SIZE);
        recordRecentRegion(resolvedSlug);
        setTagFilter("all");
        setCompareIds([]);
        const firstPlace = json.selectedRegion.recommendedPlaces?.[0]?.id || null;
        setSelectedPlaceId(firstPlace);
        setExpandedPlaceId(null);
        setMapView("places");
      }
    } catch {
      if (!controller.signal.aborted) toast.error("지역 추천 업소 정보를 불러오지 못했습니다.");
    } finally {
      if (pendingRegion.current === controller) {
        pendingRegion.current = null;
        setLoadingRegion(false);
      }
    }
  };

  const handleFindMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.info("이 브라우저에서는 위치 확인을 지원하지 않습니다. 아래 시·도 선택기에서 동네를 골라 주세요.");
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const { district, distanceKm } = findNearestAdminDistrict(
          pos.coords.longitude,
          pos.coords.latitude,
          publishedGenrankSlugs.size > 0 ? publishedGenrankSlugs : undefined
        );
        toast.success(
          `현재 위치에서 가장 가까운 지원 지역 '${district.displayName}'(${distanceKm}km)로 이동합니다.`
        );
        fetchRegionOrIndustry(data.industryKey, district.slug);
      },
      () => {
        setLocatingGps(false);
        toast.info("위치 권한이 허용되지 않았습니다. 아래 시·도 탭이나 검색창에서 내 동네를 선택해 주세요.");
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
    );
  };

  const publishedGenrankSlugs = useMemo(
    () => new Set(data.regions.filter((r) => r.isCurrentIndustryPublished).map((r) => r.slug)),
    [data.regions]
  );

  // Autocomplete strictly across GenRank-supported regions for the selected industry
  const quickMatches = useMemo(
    () =>
      regionFilter.trim()
        ? searchAllKoreanAdminDistricts(
            regionFilter,
            10,
            publishedGenrankSlugs.size > 0 ? publishedGenrankSlugs : undefined
          )
        : [],
    [regionFilter, publishedGenrankSlugs]
  );

  const sel = data.selectedRegion;
  const reqAdmin = sel.requestedAdmin;
  const currentAdminSlug = reqAdmin?.slug || sel.slug;
  const currentDisplayRegion = reqAdmin?.displayName || sel.shortName;
  const currentProvinceName = reqAdmin?.provinceName || sel.province;
  const currentCommercialDistricts = reqAdmin?.commercialDistricts || [];
  const allPlaces = sel.recommendedPlaces;

  const weeklyLiveCount = useMemo(
    () => allPlaces.filter((p) => p.dataTier !== "recent_4w").length,
    [allPlaces]
  );

  // Build available practical purpose filter tags dynamically from real extracted place tags
  const availableFilterTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPlaces) {
      for (const t of p.highlightTags) {
        if (t.includes("공통 추천") || t.includes("최근 4주") || t.includes(sel.shortName)) continue;
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([tag, count]) => ({ tag, count }));
  }, [allPlaces, sel.shortName]);

  const filteredPlaces = useMemo(() => {
    let base = allPlaces;
    if (tagFilter === "weekly_live") {
      base = base.filter((p) => p.dataTier !== "recent_4w");
    } else if (tagFilter === "multi_ai") {
      base = base.filter((p) => p.aiCount >= 2);
    } else if (tagFilter === "local_only") {
      base = base.filter((p) => p.matchesSelectedDistrict);
    } else if (tagFilter !== "all") {
      base = base.filter((p) => p.highlightTags.includes(tagFilter));
    }

    if (commercialHubFilter) {
      const token = commercialHubFilter.replace(/\([^)]*\)/g, "").replace(/(동|읍|면|역|지구|신도시|국제신도시)$/, "").trim();
      const matched = base.filter((p) => {
        const hay = `${p.name} ${p.roadAddress || ""} ${p.locationHint || ""} ${p.reasons.map((r) => r.quote).join(" ")}`;
        return hay.includes(commercialHubFilter) || (token.length >= 2 && hay.includes(token));
      });
      if (matched.length > 0) return matched;
    }
    return base;
  }, [allPlaces, tagFilter, commercialHubFilter]);

  const visiblePlaces = useMemo(
    () => filteredPlaces.slice(0, visibleCount),
    [filteredPlaces, visibleCount]
  );

  const comparedPlaces = useMemo(
    () => allPlaces.filter((p) => compareIds.includes(p.id)),
    [allPlaces, compareIds]
  );

  const selectPlace = useCallback((id: string) => {
    setSelectedPlaceId(id);
    setExpandedPlaceId(id);
  }, []);

  const toggleCompare = useCallback((id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 3) {
        toast.info("업소 비교는 최대 3곳까지 동시에 담을 수 있습니다.");
        return prev;
      }
      const target = allPlaces.find((p) => p.id === id);
      if (target) {
        toast.success(`${withJosa(target.name, "을/를")} 비교함에 담았습니다.`);
      }
      return [...prev, id];
    });
  }, [allPlaces]);

  const currentIndustryMeta =
    LOCAL_INDUSTRIES.find((i) => i.key === data.industryKey) || LOCAL_INDUSTRIES[0];

  const activeProvinceMeta =
    KOREAN_PROVINCES.find((p) => p.code === activeProvince) || KOREAN_PROVINCES[0];

  const locationBtnLabel = formatDistrictButtonLabel(
    activeProvinceMeta.shortName,
    reqAdmin?.name || sel.shortName
  );
  const currentAdminDistrict = getAdminDistrictBySlug(currentAdminSlug);
  const exactNaverRegionQuery = currentAdminDistrict
    ? buildFullRegionSearchQuery(currentAdminDistrict, sel.industryName)
    : `${currentProvinceName} ${currentDisplayRegion} ${sel.industryName}`.trim();

  return (
    <div className="pb-24">
      {/* Step 1: Sleek Consumer Bar — Location Trigger + GPS + 8 Industries + Quick Search */}
      <div className="xl:sticky xl:top-[66px] z-30 bg-[#FAF9F6]/96 backdrop-blur-md border-b border-[#E2E5EE]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Clean Location Selector Pill + GPS Button */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setRegionPickerOpen(true)}
              className="h-10 px-3.5 rounded-[12px] bg-white border-[1.5px] border-[#0038FF] shadow-[0_2px_8px_rgba(0,56,255,0.1)] hover:bg-[#EDF1FF] text-[#111111] text-xs sm:text-[13px] font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <MapPin className="w-4 h-4 text-[#0038FF] shrink-0" aria-hidden="true" />
              {locationBtnLabel.prefix && (
                <span className="text-[#5C6370] font-bold">{locationBtnLabel.prefix}</span>
              )}
              <span>{locationBtnLabel.label}</span>
              <ChevronDown className="w-4 h-4 text-[#0038FF]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleFindMyLocation}
              disabled={locatingGps}
              title="현재 내 위치에서 가장 가까운 동네 자동 찾기"
              className="h-10 px-3 rounded-[12px] bg-[#111111] text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[#0038FF] transition-colors cursor-pointer disabled:opacity-60"
            >
              {locatingGps ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-[#FFD400]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">내 주변</span>
            </button>
          </div>

          {/* Center: 8 Everyday Industry Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {LOCAL_INDUSTRIES.map((ind) => (
              <button
                key={ind.key}
                type="button"
                onClick={() => fetchRegionOrIndustry(ind.key, currentAdminSlug)}
                className={cn(
                  "h-9 px-3.5 rounded-full text-xs font-extrabold whitespace-nowrap cursor-pointer transition-all",
                  data.industryKey === ind.key
                    ? "bg-[#FF4D00] text-white shadow-sm"
                    : "bg-white border border-[#D4D8E2] text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF]"
                )}
              >
                {ind.name}
              </button>
            ))}
          </div>

          {/* Right: Quick Search + National Map Toggle */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#0038FF] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                aria-label="지원 지역·상권 검색"
                placeholder="동네 검색 (강남, 구미, 분당, 둔산...)"
                className="h-9 pl-8 pr-3 w-[190px] sm:w-[215px] rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] focus:border-[#0038FF] text-xs font-semibold text-[#111111]"
              />
              {quickMatches.length > 0 && (
                <div className="absolute right-0 mt-1.5 w-[290px] max-h-[320px] overflow-y-auto rounded-[14px] bg-white border-[1.5px] border-[#CFD5E2] p-1.5 z-50 shadow-xl">
                  {quickMatches.map((d) => (
                    <button
                      key={d.slug}
                      type="button"
                      onClick={() => {
                        setRegionFilter("");
                        fetchRegionOrIndustry(data.industryKey, d.slug);
                      }}
                      className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-[#EDF1FF] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#111111] truncate">
                          {d.displayName}
                        </div>
                        <div className="text-[11px] font-medium text-[#5C6370] truncate">
                          {d.provinceName}
                          {d.commercialDistricts?.length
                            ? ` · ${d.commercialDistricts.slice(0, 3).join(", ")}`
                            : ""}
                        </div>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#ECFDF5] text-[#059669]">
                        AI 측정
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMapView((v) => (v === "places" ? "national" : "places"))}
              className={cn(
                "h-9 px-3 rounded-[10px] text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap inline-flex items-center gap-1.5",
                mapView === "national"
                  ? "bg-[#0038FF] border-[#0038FF] text-white"
                  : "bg-white border-[#D4D8E2] text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF]"
              )}
            >
              <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
              {mapView === "national" ? `${currentDisplayRegion} 지도` : "전국 지도"}
            </button>
          </div>
        </div>
      </div>

      {/* Main Consumer Place Finder Workspace — Map & Top Places Visible Immediately Above the Fold! */}
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 xl:px-8 pt-4 space-y-3.5">
        {/* Compact Title + Share Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Chrome3DMapPin size={40} className="hidden sm:block shrink-0" />
            <div className="min-w-0">
              <h1 className="text-xl sm:text-[26px] font-black font-display text-[#111111] tracking-[-0.03em] flex items-center gap-2 flex-wrap">
                <span>
                  <span className="text-[#0038FF]">
                    {currentDisplayRegion} {sel.industryName}
                  </span>{" "}
                  {allPlaces.length > 0 ? `AI 추천 TOP ${allPlaces.length}` : "업종 안내"}
                </span>
                {loadingRegion && (
                  <Loader2 className="w-5 h-5 animate-spin text-[#0038FF]" aria-hidden="true" />
                )}
                {!loadingRegion && data.pendingCoordinates && (
                  <span role="status" className="text-xs font-semibold text-[#52525B]">추가 위치 확인 중…</span>
                )}
              </h1>
              <p className="flex flex-wrap items-center gap-x-2 text-xs sm:text-[13px] text-[#52525B] font-medium">
                <span>{currentIndustryMeta.highlights} 기준</span>
                <span>{data.edition} 주간 집계</span>
                <GenRankSource page="q" slug={sel.questionSlug} />
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => setRegionPickerOpen(true)}>
              <MapPin className="w-3.5 h-3.5 text-[#0038FF]" aria-hidden="true" />
              다른 지역 선택
            </Button>
            <Button variant="cobalt" size="sm" onClick={() => setShareOpen(true)}>
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              추천 공유
            </Button>
          </div>
        </div>

        {/* Transparent Banner ONLY when user switched to an industry unpublished in this specific region */}
        {reqAdmin && reqAdmin.coverageMode !== "direct" && (
          <div className="rounded-[14px] px-4 py-2.5 border bg-[#FFFBEB] border-[#FDE68A] text-[#78350F] flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-bold leading-snug">
                {reqAdmin.displayName}에서는 아직 &lsquo;{sel.industryName}&rsquo; 업종이 미측정 상태입니다. 가까운 지원 거점({reqAdmin.sourceRegionShortName} · {reqAdmin.distanceKm}km)이나 이 지역의 다른 업종을 확인해 보세요.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {reqAdmin.sourceRegionSlug && (
                <button
                  type="button"
                  onClick={() => fetchRegionOrIndustry(data.industryKey, reqAdmin.sourceRegionSlug!)}
                  className="inline-flex items-center gap-1 h-7 px-3 rounded-[8px] bg-white border border-[#C4D2FF] text-[#0038FF] font-extrabold hover:bg-[#0038FF] hover:text-white transition-colors cursor-pointer"
                >
                  가까운 {reqAdmin.sourceRegionShortName} {sel.industryName} ({reqAdmin.distanceKm}km) →
                </button>
              )}
              <a
                href={`https://map.naver.com/p/search/${encodeURIComponent(exactNaverRegionQuery)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 h-7 px-3 rounded-[8px] bg-[#16A34A] text-white font-extrabold hover:bg-[#15803D]"
              >
                <Navigation className="w-3 h-3" aria-hidden="true" />
                네이버 지도 &lsquo;{reqAdmin.displayName}&rsquo; 검색
              </a>
            </div>
          </div>
        )}

        {/* Single Clean Filter Row (Commercial Hub Dropdown + Practical Condition Chips) */}
        {allPlaces.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {currentCommercialDistricts.length > 0 && (
              <label className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-white border border-[#CFD5E2] text-xs font-bold text-[#111111] shrink-0">
                <SlidersHorizontal className="w-3 h-3 text-[#0038FF]" aria-hidden="true" />
                <span className="sr-only">상권 선택</span>
                <select
                  value={commercialHubFilter || ""}
                  onChange={(e) => {
                    setCommercialHubFilter(e.target.value || null);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  aria-label="세부 상권 필터"
                  className="bg-transparent text-xs font-extrabold text-[#111111] outline-none cursor-pointer pr-1"
                >
                  <option value="">상권: 전체</option>
                  {currentCommercialDistricts.map((hub) => (
                    <option key={hub} value={hub}>
                      {hub}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={() => {
                setTagFilter("all");
                setVisibleCount(PAGE_SIZE);
              }}
              className={cn(
                "h-8 px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0",
                tagFilter === "all"
                  ? "bg-[#111111] text-white"
                  : "bg-white border border-[#D9DEE8] text-[#3F4450] hover:border-[#111111]"
              )}
            >
              전체 ({allPlaces.length})
            </button>

            {weeklyLiveCount > 0 && weeklyLiveCount < allPlaces.length && (
              <button
                type="button"
                onClick={() => {
                  setTagFilter("weekly_live");
                  setVisibleCount(PAGE_SIZE);
                }}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0",
                  tagFilter === "weekly_live"
                    ? "bg-[#0038FF] text-white"
                    : "bg-[#EDF1FF] text-[#0038FF] hover:bg-[#DDE6FF]"
                )}
              >
                상세 추천 ({weeklyLiveCount})
              </button>
            )}

            {allPlaces.some((p) => p.aiCount >= 2) && (
              <button
                type="button"
                onClick={() => {
                  setTagFilter("multi_ai");
                  setVisibleCount(PAGE_SIZE);
                }}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0",
                  tagFilter === "multi_ai"
                    ? "bg-[#0038FF] text-white"
                    : "bg-[#EDF1FF] text-[#0038FF] hover:bg-[#DDE6FF]"
                )}
              >
                AI 공통 ({allPlaces.filter((p) => p.aiCount >= 2).length})
              </button>
            )}

            {availableFilterTags.slice(0, 6).map(({ tag, count }) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setTagFilter(tag);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0",
                  tagFilter === tag
                    ? "bg-[#FF4D00] text-white"
                    : "bg-white border border-[#D9DEE8] text-[#3F4450] hover:border-[#FF4D00] hover:text-[#FF4D00]"
                )}
              >
                {tag} ({count})
              </button>
            ))}
          </div>
        )}

        {/* Main Split Workspace: Interactive Map (7 Col) + Ranked Actionable Place Cards (5 Col) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7-Col Map Container — ALWAYS stays on clicked district's Naver Map in places view! */}
          <Card className="lg:col-span-7 overflow-hidden">
            {mapView === "places" ? (
              <LocalPlaceLeafletMap
                regionName={currentDisplayRegion}
                industryName={sel.industryName}
                exactNaverRegionQuery={exactNaverRegionQuery}
                centerCoords={reqAdmin?.coords || sel.coords}
                places={filteredPlaces}
                totalFilteredCount={filteredPlaces.length}
                selectedPlaceId={selectedPlaceId}
                compareIds={compareIds}
                enrichmentProvider={sel.enrichmentProvider}
                onSelectPlace={selectPlace}
                onToggleCompare={toggleCompare}
              />
            ) : (
              <div className="flex flex-col">
                {mapView === "national" && (
                  <div className="px-4 py-2.5 bg-[#EDF1FF] border-b border-[#C4D2FF] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0038FF]">
                      지도에서 원하는 지역 핀을 클릭하면 해당 지역의 추천 업소 지도로 바로 이동합니다.
                    </span>
                    <div className="inline-flex p-0.5 rounded-[8px] bg-white border border-[#C4D2FF]">
                      {(
                        [
                          ["dispute", "AI 충돌"],
                          ["chatgpt", "ChatGPT"],
                          ["naver", "네이버 AI"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setColorMode(mode)}
                          className={cn(
                            "h-7 px-2.5 rounded-[6px] text-[11px] font-bold cursor-pointer",
                            colorMode === mode
                              ? "bg-[#0038FF] text-white"
                              : "text-[#52525B] hover:text-[#111111]"
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <KoreaTurfMap
                  regions={data.regions}
                  selectedSlug={sel.slug}
                  colorMode={colorMode}
                  onSelectRegion={(slug) => fetchRegionOrIndustry(data.industryKey, slug)}
                />
              </div>
            )}
          </Card>

          {/* Right 5-Col Actionable Ranked Place Cards */}
          <div className="lg:col-span-5 space-y-3.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-black font-display text-[#111111] flex items-center gap-2">
                <Chrome3DSphere variant="orange" size={18} />
                <span>
                  {currentDisplayRegion} {sel.industryName} 추천 업소 ({filteredPlaces.length}곳)
                </span>
              </h2>
              <span className="text-xs font-semibold text-[#5C6370]">
                {visiblePlaces.length}/{filteredPlaces.length}곳 표시 중
              </span>
            </div>

            {filteredPlaces.length === 0 ? (
              <Card className="p-6 space-y-4">
                {tagFilter !== "all" || commercialHubFilter ? (
                  <div className="text-center space-y-3">
                    <p className="text-sm font-bold text-[#111111]">
                      선택한 조건에 맞는 업소가 없습니다
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setTagFilter("all");
                        setCommercialHubFilter(null);
                      }}
                    >
                      조건 필터 초기화
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[#EDF1FF] text-[#0038FF] text-[11px] font-extrabold">
                        {currentDisplayRegion} 현지 검색 안내
                      </span>
                      <p className="text-base font-black text-[#111111]">
                        {currentDisplayRegion} {sel.industryName} 추천 결과를 불러올 수 없습니다
                      </p>
                      <p className="text-xs text-[#52525B] leading-relaxed break-keep">
                        {data.quotaMode === "live_hybrid"
                          ? "이 지역의 측정 결과가 없거나 조회가 지연되고 있습니다."
                          : "저장된 데이터에 이 지역과 업종의 상세 결과가 없습니다."}{" "}
                        다른 지역을 선택하거나 네이버 지도에서 <strong>{exactNaverRegionQuery}</strong> 목록을 확인하세요.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => fetchRegionOrIndustry("services-health-dental", "seoul-gangnam")}>
                        강남 치과 예시 보기
                      </Button>
                      <a
                        href={`https://map.naver.com/p/search/${encodeURIComponent(exactNaverRegionQuery)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[11px] bg-[#16A34A] text-white text-xs font-extrabold hover:bg-[#15803D]"
                      >
                        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                        네이버 지도에서 &lsquo;{currentDisplayRegion} {sel.industryName}&rsquo; 보기
                      </a>
                    </div>

                    {data.quotaMode === "live_hybrid" && sel.availableIndustryKeys.some((key) => key !== sel.industryKey) && (
                      <div className="space-y-2 pt-3 border-t border-[#ECEEF4]">
                        <div className="text-xs font-extrabold text-[#111111]">
                          {currentDisplayRegion}에서 측정한 다른 업종
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {LOCAL_INDUSTRIES.filter((ind) =>
                            ind.key !== sel.industryKey && sel.availableIndustryKeys.includes(ind.key)
                          ).map((ind) => (
                            <button
                              key={ind.key}
                              type="button"
                              onClick={() => fetchRegionOrIndustry(ind.key, currentAdminSlug)}
                              className="h-9 px-3 rounded-full bg-[#FAF9F6] border border-[#D4D8E2] text-xs font-bold text-[#111111] hover:border-[#FF4D00] hover:text-[#FF4D00] transition-colors cursor-pointer"
                            >
                              {currentDisplayRegion} {ind.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {sel.nearbyAvailableRegions && sel.nearbyAvailableRegions.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-[#ECEEF4]">
                        <div className="text-xs font-extrabold text-[#0038FF]">
                          가까운 AI 직접 측정 거점 (클릭 시 이동)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sel.nearbyAvailableRegions.map((near) => (
                            <button
                              key={near.slug}
                              type="button"
                              onClick={() => fetchRegionOrIndustry(data.industryKey, near.slug)}
                              className="h-9 px-3 rounded-full bg-[#EDF1FF] border border-[#C4D2FF] text-xs font-extrabold text-[#0038FF] hover:bg-[#0038FF] hover:text-white transition-colors cursor-pointer"
                            >
                              {near.shortName} {sel.industryName} ({near.distanceKm}km) →
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </Card>
            ) : (
              <div className="space-y-3 max-h-[660px] overflow-y-auto pr-1">
                {visiblePlaces.map((place: RecommendedPlace) => {
                  const isSelected = selectedPlaceId === place.id;
                  const isExpanded = expandedPlaceId === place.id;
                  const isCompared = compareIds.includes(place.id);

                  return (
                    <Card
                      key={place.id}
                      className={cn(
                        "p-4 space-y-3 transition-all cursor-pointer",
                        isSelected
                          ? "border-[#0038FF] ring-2 ring-[#EDF1FF] bg-white"
                          : "hover:border-[#99B3FF]"
                      )}
                      onClick={() => {
                        setSelectedPlaceId(place.id);
                        setMapView("places");
                      }}
                    >
                      {/* Top Row: Rank + Name + Consensus/Local/4w Badge + Compare Button */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "inline-flex items-center justify-center h-6 px-2 rounded-full text-xs font-black tabular-nums",
                                place.consensusRank === 1
                                  ? "bg-[#FF4D00] text-white"
                                  : place.consensusRank <= 3
                                    ? "bg-[#0038FF] text-white"
                                    : "bg-[#111111] text-white"
                              )}
                            >
                              {place.consensusRank}위
                            </span>
                            {place.dataTier === "recent_4w" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F3F4F8] text-[#52525B] text-[10px] font-extrabold">
                                최근 4주 검증
                              </span>
                            )}
                            {place.aiCount >= 2 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFD400] text-[#111111] text-[11px] font-black">
                                {place.aiCount}개 AI 공통 추천
                              </span>
                            ) : place.recommendedBy[0] ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F3F4F8] text-[#3F4450] text-[11px] font-bold">
                                {ENGINE_FRIENDLY_NAME[place.recommendedBy[0].engine]}{" "}
                                {place.recommendedBy[0].rank}위
                              </span>
                            ) : null}
                          </div>

                          <h3 className="text-base font-black text-[#111111] leading-snug">
                            {place.name}
                          </h3>

                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#52525B]">
                            {place.roadAddress || place.locationHint ? (
                              <span className="inline-flex items-center gap-1">
                                <MapPin
                                  className={cn(
                                    "w-3.5 h-3.5 shrink-0",
                                    place.coordAccuracy === "exact"
                                      ? "text-[#059669]"
                                      : "text-[#0038FF]"
                                  )}
                                  aria-hidden="true"
                                />
                                {place.roadAddress || place.locationHint}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#854D0E] bg-[#FFF8CC] px-2 py-0.5 rounded-full">
                                상세 주소 미확인 · 아래 네이버 지도에서 확인
                              </span>
                            )}
                            {place.phone && (
                              <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                                <Phone className="w-3 h-3" aria-hidden="true" />
                                {place.phone}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCompare(place.id);
                          }}
                          className={cn(
                            "shrink-0 inline-flex items-center gap-1 h-8 px-2.5 rounded-[9px] text-xs font-bold border transition-colors cursor-pointer",
                            isCompared
                              ? "bg-[#0038FF] border-[#0038FF] text-white"
                              : "bg-[#FAF9F6] border-[#D4D8E2] text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF]"
                          )}
                        >
                          {isCompared ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              비교 담김
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              비교
                            </>
                          )}
                        </button>
                      </div>

                      {/* Concrete Strength Tags */}
                      <div className="flex flex-wrap gap-1.5">
                        {place.highlightTags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 rounded-full bg-[#EDF1FF] text-[#0038FF] text-[11px] font-extrabold"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {/* Practical AI Final Verdict Box */}
                      <div className="p-3 rounded-[12px] bg-[#FAF9F6] border border-[#E6E8EF] space-y-1.5">
                        <div className="text-xs font-extrabold text-[#111111] flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded-md bg-[#EDF1FF] text-[#0038FF] text-[10px] font-black">
                            AI 답변 요약
                          </span>
                          <span>{place.bestFor}</span>
                        </div>
                        <p className="text-xs text-[#3F4450] leading-relaxed break-keep">
                          {place.aiVerdict || place.reasons[0]?.summary}
                        </p>

                        {/* Expandable per-AI opinions */}
                        {place.reasons.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedPlaceId(isExpanded ? null : place.id);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0038FF] hover:underline pt-0.5 cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                AI별 상세 평가 접기
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                              </>
                            ) : (
                              <>
                                AI별 상세 평가 {place.reasons.length}건 더 보기
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              </>
                            )}
                          </button>
                        )}

                        {isExpanded && (
                          <div className="space-y-2 pt-2 border-t border-[#E6E8EF]">
                            {place.reasons.map((r) => (
                              <div key={`${place.id}-${r.engine}`} className="text-xs space-y-0.5">
                                <div className="flex items-center gap-1.5 font-extrabold">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: ENGINE_LIGHT_COLOR[r.engine] }}
                                  />
                                  <span className="text-[#111111]">
                                    {ENGINE_FRIENDLY_NAME[r.engine]}
                                  </span>
                                  <span className="text-[11px] font-mono-code text-[#0038FF]">
                                    {r.rank}위 추천
                                  </span>
                                </div>
                                <p className="text-[#3F4450] leading-relaxed pl-3.5">{r.quote}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Practical Action Links */}
                      <div
                        className="flex flex-wrap items-center justify-between gap-2 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a
                            href={place.externalLinks.naverMapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] text-[11px] font-extrabold hover:bg-[#D1FAE5]"
                          >
                            <Navigation className="w-3 h-3" aria-hidden="true" />
                            네이버 지도
                          </a>
                          {place.externalLinks.officialUrl && (
                            <a
                              href={place.externalLinks.officialUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] bg-white border border-[#D4D8E2] text-[#3F4450] text-[11px] font-bold hover:border-[#0038FF] hover:text-[#0038FF]"
                            >
                              <Globe className="w-3 h-3" aria-hidden="true" />
                              홈페이지
                            </a>
                          )}
                        </div>

                        <Link
                          prefetch={false}
                          href={`/xray?brand=${encodeURIComponent(place.slug)}`}
                          className="text-[11px] font-bold text-[#5C6370] hover:text-[#0038FF]"
                        >
                          출처 분석 →
                        </Link>
                      </div>
                    </Card>
                  );
                })}

                {/* Load More / Pagination Controls */}
                {visibleCount < filteredPlaces.length && (
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="md"
                      className="flex-1"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    >
                      더 보기 (+{Math.min(PAGE_SIZE, filteredPlaces.length - visibleCount)}곳 · 남은{" "}
                      {filteredPlaces.length - visibleCount}곳)
                    </Button>
                    <Button
                      variant="ghost"
                      size="md"
                      onClick={() => setVisibleCount(filteredPlaces.length)}
                    >
                      전체 보기
                    </Button>
                  </div>
                )}

                {/* Adjacent Living-Zone Expansion for Small or Strictly-Filtered Lists */}
                {(filteredPlaces.length < 10 || sel.adjacentRecommendation) &&
                  sel.nearbyAvailableRegions &&
                  sel.nearbyAvailableRegions.length > 0 && (
                    <Card className="p-4 bg-[#FAF9F6] border-dashed border-[#C4D2FF] space-y-2.5">
                      <div className="text-xs font-extrabold text-[#0038FF]">
                        인접 지역 {sel.industryName} 추천 업소 함께 보기
                      </div>
                      {sel.adjacentRecommendation && sel.adjacentRecommendation.places.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-[#52525B]">
                            {sel.adjacentRecommendation.regionShortName} ({sel.adjacentRecommendation.distanceKm}km) 주요 추천:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {sel.adjacentRecommendation.places.slice(0, 4).map((adj) => (
                              <a
                                key={adj.id}
                                href={adj.externalLinks.naverMapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-2 rounded-[10px] bg-white border border-[#E2E5EE] hover:border-[#0038FF] text-xs font-bold text-[#111111] flex items-center justify-between gap-1"
                              >
                                <span className="truncate">{adj.name}</span>
                                <ExternalLink className="w-3 h-3 text-[#0038FF] shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {sel.nearbyAvailableRegions.slice(0, 3).map((near) => (
                          <button
                            key={near.slug}
                            type="button"
                            onClick={() => fetchRegionOrIndustry(data.industryKey, near.slug)}
                            className="h-8 px-3 rounded-full bg-white border border-[#C4D2FF] text-xs font-bold text-[#0038FF] hover:bg-[#0038FF] hover:text-white transition-colors cursor-pointer"
                          >
                            {near.shortName} {sel.industryName} ({near.distanceKm}km) →
                          </button>
                        ))}
                      </div>
                    </Card>
                  )}
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Deep-Dive Section: Per-AI Engine Matrix & Local Citation DNA */}
        {sel.hasLiveDetail && Object.keys(sel.topBrandsByEngine || {}).length > 0 && (
          <Card className="overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRawBreakdown((v) => !v)}
              aria-expanded={showRawBreakdown}
              className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer"
            >
              <div>
                <div className="text-xs font-extrabold text-[#0038FF]">
                  심화 데이터 · 6개 AI별 순위표 &amp; 참고한 동네 출처
                </div>
                <div className="text-sm font-extrabold text-[#111111] mt-0.5">
                  ChatGPT · 네이버 AI · Claude · Gemini가 각각 어떤 순위로 추천하고 어느 사이트를
                  참고했는지 보기
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F3F4F8] text-xs font-bold text-[#111111] shrink-0">
                {showRawBreakdown ? "접기" : "자세히 보기"}
                {showRawBreakdown ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
            </button>

            {showRawBreakdown && (
              <div className="px-6 pb-6 pt-2 border-t border-[#E6E8EF] grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CORE_ENGINE_IDS.map((engId: AiEngineId) => {
                    const list = sel.topBrandsByEngine[engId];
                    if (!list || list.length === 0) return null;
                    return (
                      <div
                        key={engId}
                        className="p-3.5 rounded-[14px] bg-[#FAF9F6] border border-[#E2E5EE] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <EngineBadge engine={engId} />
                          <span className="text-[11px] font-bold text-[#5C6370]">
                            비중 {Math.round(AI_ENGINE_META[engId].weight * 100)}%
                          </span>
                        </div>
                        <ol className="space-y-1">
                          {list.slice(0, 3).map((item) => (
                            <li
                              key={`${engId}-${item.slug}-${item.rank}`}
                              className="flex items-center justify-between text-xs gap-2"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="font-mono-code font-black text-[#0038FF] w-5">
                                  #{item.rank}
                                </span>
                                <span className="font-bold text-[#111111] truncate">
                                  {item.brand}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    );
                  })}
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#111111]">
                    AI가 참고한 {sel.shortName} 정보 출처 비율
                  </h3>
                  <div className="space-y-2">
                    {sel.topDomains.length === 0 && (
                      <p className="text-xs text-[#52525B]">이번 측정에는 인용 사이트 정보가 없습니다.</p>
                    )}
                    {(Object.keys(CHANNEL_META) as CitationChannel[])
                      .filter((ch) => sel.channelBreakdown[ch] > 0)
                      .sort((a, b) => sel.channelBreakdown[b] - sel.channelBreakdown[a])
                      .map((ch) => (
                        <div key={ch} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#3F4450]">
                              {CHANNEL_META[ch].label}
                            </span>
                            <span className="font-mono-code font-bold text-[#111111]">
                              {sel.channelBreakdown[ch]}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#ECEEF4] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${sel.channelBreakdown[ch]}%`,
                                backgroundColor: CHANNEL_LIGHT_STYLE[ch].bar,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                  {sel.topDomains.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <div className="text-xs font-extrabold text-[#52525B]">
                        주요 참고 사이트 TOP 4
                      </div>
                      {sel.topDomains.slice(0, 4).map((d) => (
                        <a
                          key={d.domain}
                          href={d.sampleUrl || `https://${d.domain}`}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-[#FAF9F6] border border-[#E6E8EF] hover:border-[#0038FF] text-xs"
                        >
                          <span className="font-mono-code font-bold text-[#111111] truncate">
                            {formatDomainDisplay(d.domain)}
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <ChannelBadge channel={d.channel} short />
                            <ExternalLink className="w-3 h-3 text-[#5C6370]" aria-hidden="true" />
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Sticky Floating Compare Tray (when 1~3 places selected) */}
        {comparedPlaces.length > 0 && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-[780px] rounded-[18px] bg-[#111111] text-white px-4 sm:px-5 py-3.5 shadow-[0_20px_50px_-10px_rgba(17,17,17,0.45)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#FFD400]">
                <Scale className="w-4 h-4" aria-hidden="true" />
                비교함 ({comparedPlaces.length}/3)
              </span>
              {comparedPlaces.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold"
                >
                  {p.name}
                  <button
                    type="button"
                    onClick={() => toggleCompare(p.id)}
                    aria-label={`${p.name} 비교함에서 빼기`}
                    className="hover:text-[#FFD400] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="text-xs font-bold text-white/75 hover:text-white px-2 py-1 cursor-pointer"
              >
                비우기
              </button>
              <Button
                variant="primary"
                size="sm"
                disabled={comparedPlaces.length < 2}
                onClick={() => setCompareModalOpen(true)}
              >
                {comparedPlaces.length < 2
                  ? "1곳 더 담아 비교하기"
                  : `${comparedPlaces.length}곳 한눈에 비교하기`}
              </Button>
            </div>
          </div>
        )}

        {/* Side-by-Side Place Decision Comparison Modal */}
        {compareModalOpen && comparedPlaces.length >= 2 && (
          <div
            className="fixed inset-0 z-[1200] bg-[rgba(17,17,17,0.58)] backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setCompareModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="선택한 업소 한눈에 비교"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[920px] max-h-[86vh] overflow-y-auto rounded-[22px] bg-white border-[1.5px] border-[#CFD5E2] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold text-[#0038FF]">
                    {sel.shortName} {sel.industryName} 결정 도우미
                  </span>
                  <h2 className="text-xl font-black font-display text-[#111111]">
                    선택한 업소 {comparedPlaces.length}곳 한눈에 비교
                  </h2>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setCompareModalOpen(false)}
                  aria-label="비교 창 닫기"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div
                className={cn(
                  "grid gap-4",
                  comparedPlaces.length === 2 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-3"
                )}
              >
                {comparedPlaces.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-[16px] bg-[#FAF9F6] border-[1.5px] border-[#D9DEE8] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="px-2 py-0.5 rounded-full bg-[#FF4D00] text-white text-xs font-black">
                            종합 {p.consensusRank}위
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#EDF1FF] text-[#0038FF] text-xs font-extrabold">
                            {p.aiCount}개 AI 추천
                          </span>
                        </div>
                        <h3 className="text-lg font-black text-[#111111]">{p.name}</h3>
                        <p className="text-xs font-semibold text-[#52525B] mt-0.5">
                          {p.roadAddress || p.locationHint || `${sel.shortName} 인근`}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-extrabold text-[#5C6370]">추천 대상</div>
                        <div className="text-xs font-bold text-[#111111] bg-white p-2.5 rounded-[10px] border border-[#E6E8EF]">
                          {p.bestFor}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-extrabold text-[#5C6370]">답변에서 언급된 특징</div>
                        <div className="flex flex-wrap gap-1">
                          {p.highlightTags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-full bg-[#FFF8CC] text-[#713F12] text-[11px] font-extrabold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-extrabold text-[#5C6370]">실제 AI 평가 요약</div>
                        <p className="text-xs text-[#3F4450] leading-relaxed">
                          {p.reasons[0]?.quote}
                        </p>
                      </div>
                    </div>

                    <div className="grid pt-3 border-t border-[#E6E8EF]">
                      <a
                        href={p.externalLinks.naverMapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 h-9 rounded-[10px] bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D]"
                      >
                        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                        네이버 지도
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {regionPickerOpen && (
          <RegionPickerModal
            open={regionPickerOpen}
            onClose={() => setRegionPickerOpen(false)}
            currentSlug={currentAdminSlug}
            currentIndustryName={sel.industryName}
            initialProvince={activeProvince}
            publishedGenrankSlugs={publishedGenrankSlugs}
            recentSlugs={recentSlugs}
            locatingGps={locatingGps}
            onSelectDistrict={(slug) => fetchRegionOrIndustry(data.industryKey, slug)}
            onFindMyLocation={handleFindMyLocation}
          />
        )}

        <ShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          title={`${sel.shortName} ${sel.industryName} AI 추천 카드 공유`}
          sharePath={`/map?industry=${encodeURIComponent(data.industryKey)}&region=${encodeURIComponent(sel.slug)}`}
          ogImageUrl={`/api/og/region?region=${encodeURIComponent(sel.slug)}&industry=${encodeURIComponent(data.industryKey)}&v=2`}
          shareText={
            sel.hasLiveDetail
              ? `${sel.shortName} ${sel.industryName} AI 추천 1위: ChatGPT는 ${sel.chatgptTop1}, 네이버 AI는 ${sel.naverTop1}! 실제 추천 이유와 지도 위치를 확인해 보세요.`
              : `우리 동네 ${sel.shortName} ${sel.industryName} AI 추천 업소를 CiteRay에서 확인해 보세요.`
          }
        />
      </div>
    </div>
  );
}
