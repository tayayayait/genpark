"use client";

import React, { useEffect, useMemo, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { Compass, List, Map as MapIcon, ZoomIn } from "lucide-react";
import type { LocalMapView } from "@/infrastructure/genrank/repository";
import {
  KOREA_MACRO_REGIONS,
  getMacroRegionIdForProvince,
  type MacroRegionId,
} from "@/domain/korea-region-coords";
import { cn } from "@/lib/utils";

export type MapColorMode = "dispute" | "chatgpt" | "naver";
type ZoomPreset = "all" | "metro" | "central" | "south";

const ZOOM_CONFIG: Record<
  ZoomPreset,
  { label: string; center: [number, number]; scale: number }
> = {
  all: { label: "전국 보기 (75)", center: [127.72, 35.92], scale: 5200 },
  metro: { label: "수도권 (46)", center: [127.01, 37.47], scale: 25000 },
  central: { label: "충청·강원 (10)", center: [127.85, 37.05], scale: 8800 },
  south: { label: "영남·호남·제주 (19)", center: [127.95, 34.85], scale: 7600 },
};

/** Well-spaced nationwide hub labels across ALL Korean provinces with collision-free offsets */
const NATIONAL_LABEL_OFFSETS: Record<string, { dx: number; dy: number }> = {
  "seoul-gangnam": { dx: -8, dy: -12 },
  "incheon-songdo": { dx: -26, dy: 4 },
  "gg-suwon": { dx: -4, dy: 16 },
  chuncheon: { dx: 0, dy: -11 },
  gangneung: { dx: 12, dy: -10 },
  wonju: { dx: 14, dy: 14 },
  cheonan: { dx: -16, dy: -10 },
  cheongju: { dx: 16, dy: -10 },
  daejeon: { dx: -14, dy: 15 },
  jeonju: { dx: -14, dy: -10 },
  "gwangju-sangmu": { dx: -16, dy: -10 },
  mokpo: { dx: -12, dy: 15 },
  yeosu: { dx: 10, dy: 15 },
  gumi: { dx: -14, dy: -10 },
  "daegu-suseong": { dx: 2, dy: 16 },
  pohang: { dx: 16, dy: -8 },
  ulsan: { dx: 18, dy: 4 },
  changwon: { dx: -12, dy: 15 },
  "busan-haeundae": { dx: 14, dy: 15 },
  jeju: { dx: 0, dy: -12 },
};

/** Clean non-overlapping label offsets in Metro Zoom (fixes 강남구/송파구/분당 overlap) */
const METRO_LABEL_OFFSETS: Record<string, { dx: number; dy: number }> = {
  "seoul-gangnam": { dx: -18, dy: 16 },
  "seoul-songpa": { dx: 26, dy: 6 },
  "seoul-jongno": { dx: 0, dy: -12 },
  "seoul-mapo": { dx: -22, dy: -8 },
  "seoul-nowon": { dx: 18, dy: -10 },
  "seoul-gangseo": { dx: -26, dy: 4 },
  "gg-bundang": { dx: 14, dy: 16 },
  "gg-suwon": { dx: -16, dy: 16 },
  "gg-ilsan": { dx: -18, dy: -10 },
  "gg-dongtan": { dx: 18, dy: 16 },
  "incheon-songdo": { dx: -24, dy: 14 },
  "incheon-bupyeong": { dx: -28, dy: -8 },
};

type MapRegion = LocalMapView["regions"][number];

export function KoreaTurfMap({
  regions,
  selectedSlug,
  colorMode,
  onSelectRegion,
}: {
  regions: MapRegion[];
  selectedSlug: string;
  colorMode: MapColorMode;
  onSelectRegion: (slug: string) => void;
}) {
  const [topo, setTopo] = useState<Topology | null>(null);
  const [zoomPreset, setZoomPreset] = useState<ZoomPreset>("all");
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [listMacroFilter, setListMacroFilter] = useState<MacroRegionId | "all">("all");
  const [hovered, setHovered] = useState<{
    region: MapRegion;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    fetch("/geo/korea-provinces-topo.json")
      .then((r) => r.json())
      .then((json: Topology) => setTopo(json))
      .catch(() => setTopo(null));
  }, []);

  const width = 640;
  const height = 560;

  const { provincePaths, projection } = useMemo(() => {
    const cfg = ZOOM_CONFIG[zoomPreset];
    const proj = geoMercator()
      .center(cfg.center)
      .scale(cfg.scale)
      .translate([width / 2, height / 2]);
    const pathGen = geoPath().projection(proj);

    let paths: Array<{ id: string; d: string; name: string }> = [];
    if (topo) {
      const objKey = Object.keys(topo.objects)[0];
      const geo = feature(
        topo,
        topo.objects[objKey] as GeometryCollection
      ) as unknown as {
        features: Array<{ id?: string; properties?: { name?: string }; geometry: unknown }>;
      };
      paths = geo.features.map((f, idx) => ({
        id: String(f.id || idx),
        name: String(f.properties?.name || ""),
        d: pathGen(f as never) || "",
      }));
    }
    return { provincePaths: paths, projection: proj };
  }, [topo, zoomPreset]);

  const getMarkerColor = (r: MapRegion): string => {
    if (r.slug === selectedSlug) return "#FF4D00";
    if (!r.isCurrentIndustryPublished) return "#CBD5E1";
    if (colorMode === "chatgpt") {
      return r.hasLiveDetail ? "#059669" : "#34D399";
    }
    if (colorMode === "naver") {
      return r.hasLiveDetail ? "#16A34A" : "#4ADE80";
    }
    if (r.hasLiveDetail && r.isDisputed) return "#FF4D00";
    if (r.hasLiveDetail && !r.isDisputed) return "#0038FF";
    return "#3B6BFF";
  };

  const shouldShowLabel = (r: MapRegion, isSelected: boolean): boolean => {
    if (isSelected || hovered?.region.slug === r.slug) return true;
    if (zoomPreset === "all") return r.slug in NATIONAL_LABEL_OFFSETS;
    if (zoomPreset === "metro") return r.slug in METRO_LABEL_OFFSETS;
    if (zoomPreset === "central") {
      return ["강원특별자치도", "대전광역시", "세종특별자치시", "충청남도", "충청북도"].includes(
        r.province
      );
    }
    return !r.isMetroArea && (r.slug in NATIONAL_LABEL_OFFSETS || r.hasLiveDetail);
  };

  const listRegions = useMemo(() => {
    if (listMacroFilter === "all") return regions;
    return regions.filter((r) => getMacroRegionIdForProvince(r.province) === listMacroFilter);
  }, [regions, listMacroFilter]);

  return (
    <div className="flex flex-col h-full">
      {/* Map Controls */}
      <div className="px-4 py-3 bg-[#FAF9F6] border-b border-[#E6E8EF] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(ZOOM_CONFIG) as ZoomPreset[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setZoomPreset(key);
                setViewMode("map");
              }}
              className={cn(
                "inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold cursor-pointer transition-colors",
                zoomPreset === key && viewMode === "map"
                  ? "bg-[#0038FF] text-white shadow-sm"
                  : "bg-white border border-[#D4D8E2] text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF]"
              )}
            >
              {key === "metro" ? (
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {ZOOM_CONFIG[key].label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setViewMode((v) => (v === "map" ? "list" : "map"))}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] bg-white border border-[#D4D8E2] text-xs font-bold text-[#111111] hover:border-[#0038FF] hover:text-[#0038FF] cursor-pointer"
        >
          {viewMode === "map" ? (
            <>
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>75개 지역 표로 보기</span>
            </>
          ) : (
            <>
              <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>지도로 보기</span>
            </>
          )}
        </button>
      </div>

      {viewMode === "map" ? (
        <div className="relative flex-1 min-h-[440px] bg-[#F4F5F8] overflow-hidden flex items-center justify-center">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`대한민국 전국 ${regions.length}개 지역 AI 추천 지도`}
            className="w-full h-full max-h-[590px] select-none"
          >
            {/* Administrative province boundaries */}
            <g>
              {provincePaths.map((p) => (
                <path
                  key={p.id}
                  d={p.d}
                  fill="#FFFFFF"
                  stroke="#CBD2DF"
                  strokeWidth={zoomPreset === "metro" ? 1.5 : 1}
                />
              ))}
            </g>

            {/* Layer 1: All 75 Region Markers (never paint over text labels) */}
            <g>
              {[...regions]
                .sort((a, b) =>
                  a.slug === selectedSlug ? 1 : b.slug === selectedSlug ? -1 : 0
                )
                .map((r) => {
                  const pt = projection(r.coords);
                  if (!pt) return null;
                  const [cx, cy] = pt;
                  if (cx < -10 || cx > width + 10 || cy < -10 || cy > height + 10) return null;
                  const isSelected = r.slug === selectedSlug;
                  const radius = isSelected
                    ? 10
                    : r.hasLiveDetail
                      ? 7.8
                      : zoomPreset === "metro"
                        ? 6.5
                        : 4.8;
                  const fill = getMarkerColor(r);

                  return (
                    <g
                      key={r.slug}
                      role="button"
                      tabIndex={0}
                      aria-label={`${r.shortName} (${r.province}) ${
                        r.hasLiveDetail
                          ? `조회 완료, ChatGPT 1위 ${r.chatgptTop1}, 네이버 AI 1위 ${r.naverTop1}`
                          : "클릭하여 실시간 측정 조회"
                      }`}
                      className="cursor-pointer outline-none"
                      onClick={() => onSelectRegion(r.slug)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectRegion(r.slug);
                        }
                      }}
                      onMouseEnter={() => setHovered({ region: r, x: cx, y: cy })}
                      onMouseLeave={() => setHovered(null)}
                    >
                      {/* Generous invisible hit-target (24px diameter) for effortless clicking */}
                      <circle cx={cx} cy={cy} r={Math.max(12, radius + 4)} fill="transparent" />
                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={radius + 7}
                          fill="rgba(0, 56, 255, 0.14)"
                          stroke="#0038FF"
                          strokeWidth={2}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={radius}
                        fill={fill}
                        stroke={isSelected ? "#0038FF" : "#FFFFFF"}
                        strokeWidth={isSelected ? 2.5 : 1.6}
                      />
                    </g>
                  );
                })}
            </g>

            {/* Layer 2: Dedicated Text Label Layer always rendered cleanly ABOVE all pins (clickable too!) */}
            <g>
              {[...regions]
                .sort((a, b) =>
                  a.slug === selectedSlug ? 1 : b.slug === selectedSlug ? -1 : 0
                )
                .map((r) => {
                  const isSelected = r.slug === selectedSlug;
                  if (!shouldShowLabel(r, isSelected)) return null;
                  const pt = projection(r.coords);
                  if (!pt) return null;
                  const [cx, cy] = pt;
                  if (cx < -10 || cx > width + 10 || cy < -10 || cy > height + 10) return null;
                  const radius = isSelected
                    ? 10
                    : r.hasLiveDetail
                      ? 7.8
                      : zoomPreset === "metro"
                        ? 6.5
                        : 4.8;
                  const offset =
                    zoomPreset === "metro" && METRO_LABEL_OFFSETS[r.slug]
                      ? METRO_LABEL_OFFSETS[r.slug]
                      : zoomPreset === "all" && NATIONAL_LABEL_OFFSETS[r.slug]
                        ? NATIONAL_LABEL_OFFSETS[r.slug]
                        : { dx: 0, dy: -(radius + 7) };

                  return (
                    <text
                      key={`lbl-${r.slug}`}
                      x={cx + offset.dx}
                      y={cy + offset.dy}
                      textAnchor="middle"
                      fill={isSelected ? "#0038FF" : "#111111"}
                      stroke="#FFFFFF"
                      strokeWidth={4.5}
                      strokeLinejoin="round"
                      paintOrder="stroke"
                      fontSize={isSelected ? 12.5 : 11}
                      fontWeight={isSelected ? 800 : 700}
                      className="cursor-pointer select-none"
                      onClick={() => onSelectRegion(r.slug)}
                      onMouseEnter={() => setHovered({ region: r, x: cx, y: cy })}
                      onMouseLeave={() => setHovered(null)}
                    >
                      {r.shortName}
                    </text>
                  );
                })}
            </g>
          </svg>

          {/* Hover Tooltip */}
          {hovered && (
            <div
              className="pointer-events-none absolute z-20 max-w-[260px] p-3.5 rounded-[14px] bg-white/98 border-[1.5px] border-[#CFD5E2] text-xs shadow-xl"
              style={{
                left: `min(calc(100% - 270px), max(12px, ${(hovered.x / width) * 100}%))`,
                top: `max(12px, ${(hovered.y / height) * 100 - 18}%)`,
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-extrabold text-[#111111]">
                  {hovered.region.shortName} · {hovered.region.industryName}
                </span>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-extrabold",
                    hovered.region.hasLiveDetail
                      ? "bg-[#FFF0EA] text-[#FF4D00]"
                      : "bg-[#EDF1FF] text-[#0038FF]"
                  )}
                >
                  {hovered.region.hasLiveDetail ? "바로 보기" : "클릭 시 조회"}
                </span>
              </div>
              {hovered.region.hasLiveDetail ? (
                <div className="space-y-0.5 text-[#3F4450] font-medium">
                  <div>ChatGPT 1위: {hovered.region.chatgptTop1}</div>
                  <div>네이버 AI 1위: {hovered.region.naverTop1}</div>
                </div>
              ) : (
                <p className="text-[#5C6370]">
                  클릭하면 이 지역의 최신 AI 추천 1위를 바로 조회해 드립니다.
                </p>
              )}
            </div>
          )}

          {/* Clean Light Legend */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[12px] bg-white/95 border border-[#D9DEE8] text-[11px] font-bold text-[#3F4450] shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D00] border border-white shadow-xs" />
                선택 · 조회 완료
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3B6BFF] border border-white shadow-xs" />
                AI 직접 측정 거점 (클릭 시 이동)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                인접 생활권 자동 연동
              </span>
            </div>
            <span className="font-mono-code text-[#0038FF]">17개 시·도 · 75개 측정 거점</span>
          </div>
        </div>
      ) : (
        /* Accessible 75-Region List View with Macro-Region Filter Tabs */
        <div className="p-4 max-h-[580px] overflow-y-auto bg-white space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setListMacroFilter("all")}
              className={cn(
                "h-7 px-2.5 rounded-full text-[11px] font-bold cursor-pointer",
                listMacroFilter === "all"
                  ? "bg-[#111111] text-white"
                  : "bg-[#F3F4F8] text-[#3F4450] hover:bg-[#E5E8F0]"
              )}
            >
              전국 ({regions.length})
            </button>
            {KOREA_MACRO_REGIONS.map((grp) => {
              const cnt = regions.filter(
                (r) => getMacroRegionIdForProvince(r.province) === grp.id
              ).length;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setListMacroFilter(grp.id)}
                  className={cn(
                    "h-7 px-2.5 rounded-full text-[11px] font-bold cursor-pointer",
                    listMacroFilter === grp.id
                      ? "bg-[#0038FF] text-white"
                      : "bg-[#FAF9F6] border border-[#D9DEE8] text-[#3F4450] hover:border-[#0038FF]"
                  )}
                >
                  {grp.shortLabel} ({cnt})
                </button>
              );
            })}
          </div>

          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 bg-[#FAF9F6] text-xs font-extrabold text-[#52525B]">
              <tr className="border-b border-[#E2E5EE]">
                <th className="py-2.5 px-3 text-left">지역</th>
                <th className="py-2.5 px-3 text-left">시/도</th>
                <th className="py-2.5 px-3 text-left">현재 업종</th>
                <th className="py-2.5 px-3 text-left">AI 1위 (조회 지역)</th>
                <th className="py-2.5 px-3 text-right">지원 업종</th>
              </tr>
            </thead>
            <tbody>
              {listRegions.map((r) => (
                <tr
                  key={r.slug}
                  onClick={() => onSelectRegion(r.slug)}
                  className={cn(
                    "border-b border-[#F1F2F6] cursor-pointer transition-colors",
                    r.slug === selectedSlug ? "bg-[#EDF1FF]" : "hover:bg-[#FAF9F6]"
                  )}
                >
                  <td className="py-2.5 px-3 font-extrabold text-[#111111]">{r.shortName}</td>
                  <td className="py-2.5 px-3 text-xs font-medium text-[#5C6370]">{r.province}</td>
                  <td className="py-2.5 px-3 text-xs font-bold">
                    {r.isCurrentIndustryPublished ? (
                      <span className="text-[#059669]">바로 보기</span>
                    ) : (
                      <span className="text-[#94A3B8]">인근 안내</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-bold text-[#0038FF]">
                    {r.hasLiveDetail ? r.chatgptTop1 : "클릭 시 실시간 조회"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-code font-bold text-xs tabular-nums text-[#3F4450]">
                    {r.publishedLeafCount}개
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
