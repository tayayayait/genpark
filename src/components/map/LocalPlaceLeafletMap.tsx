"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Check,
  ExternalLink,
  Globe,
  Info,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Plus,
} from "lucide-react";
import type { RecommendedPlace } from "@/domain/types";
import { Button, ENGINE_FRIENDLY_NAME } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    naver?: any;
    navermap_authFailure?: () => void;
  }
}

const NCP_CLIENT_ID = process.env.NEXT_PUBLIC_NCP_MAPS_CLIENT_ID?.trim() || "";

let naverScriptPromise: Promise<boolean> | null = null;
let naverAuthFailedGlobally = false;

function loadNaverMapsScript(clientId: string): Promise<boolean> {
  if (typeof window === "undefined" || !clientId || naverAuthFailedGlobally) {
    return Promise.resolve(false);
  }
  if (window.naver?.maps?.Map) {
    return Promise.resolve(true);
  }
  if (naverScriptPromise) return naverScriptPromise;

  naverScriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(clientId)}`;
    script.async = true;
    script.onload = () => {
      resolve(Boolean(window.naver?.maps?.Map) && !naverAuthFailedGlobally);
    };
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return naverScriptPromise;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildMarkerHtml(
  place: RecommendedPlace,
  isSelected: boolean,
  isCompared: boolean
): string {
  const rankBg = isSelected
    ? "#FF4D00"
    : place.coordAccuracy === "exact"
      ? "#0038FF"
      : "#111111";

  const borderColor = isSelected ? "#FF4D00" : isCompared ? "#FFD400" : "#D4D8E2";
  const ringShadow = isSelected
    ? "0 10px 24px -4px rgba(255,77,0,0.48), 0 0 0 4px rgba(255,77,0,0.22)"
    : "0 8px 18px -6px rgba(17,17,17,0.28)";

  const shortName = place.name.length > 12 ? `${place.name.slice(0, 11)}…` : place.name;

  return `
    <div style="
      display:inline-flex;
      align-items:center;
      gap:6px;
      padding:4px 10px 4px 5px;
      border-radius:999px;
      background:#FFFFFF;
      border:2px solid ${borderColor};
      box-shadow:${ringShadow};
      transform:translate(-50%, -100%);
      white-space:nowrap;
      cursor:pointer;
      font-family:Pretendard Variable, Pretendard, sans-serif;
    ">
      <span style="
        display:inline-flex;
        align-items:center;
        justify-content:center;
        min-width:22px;
        height:22px;
        padding:0 5px;
        border-radius:999px;
        background:${rankBg};
        color:#FFFFFF;
        font-size:11px;
        font-weight:900;
      ">${place.consensusRank}</span>
      <span style="
        color:#111111;
        font-size:12px;
        font-weight:800;
        letter-spacing:-0.02em;
      ">${escapeHtml(shortName)}</span>
      ${
        place.aiCount >= 2
          ? `<span style="
              padding:1px 6px;
              border-radius:999px;
              background:#FFD400;
              color:#111111;
              font-size:10px;
              font-weight:900;
            ">${place.aiCount} AI</span>`
          : ""
      }
    </div>
  `;
}

/**
 * Separates ONLY pins that land on the exact same coordinate (e.g. 2 clinics in the same building or same dong center)
 * so every pin remains visible and clickable without dragging pins far from their real neighborhood.
 */
function getDisplayCoords(places: RecommendedPlace[]): Map<string, [number, number]> {
  const result = new Map<string, [number, number]>();
  const seen = new Map<string, number>();

  for (const p of places) {
    const key = `${p.coords[0].toFixed(4)}:${p.coords[1].toFixed(4)}`;
    const dupIdx = seen.get(key) || 0;
    seen.set(key, dupIdx + 1);
    if (dupIdx === 0) {
      result.set(p.id, p.coords);
    } else {
      const ring = Math.floor((dupIdx - 1) / 6) + 1;
      const angle = dupIdx * 2.39996; // Golden angle avoids overlaps even for 6+ places in the same dong
      const spread = (p.coordAccuracy === "exact" ? 0.00035 : 0.00125) * ring;
      result.set(p.id, [
        p.coords[0] + Math.cos(angle) * spread * 1.25,
        p.coords[1] + Math.sin(angle) * spread * 0.9,
      ]);
    }
  }
  return result;
}

/** Computes proper Naver Maps v3 LatLngBounds initialized from the first point (avoids 0-arg zoom-out bug!) */
function fitNaverBoundsSafely(
  map: any,
  naver: any,
  targetPlaces: RecommendedPlace[],
  fallbackCenter: [number, number]
) {
  if (targetPlaces.length >= 2) {
    const first = new naver.maps.LatLng(targetPlaces[0].coords[1], targetPlaces[0].coords[0]);
    const bounds = new naver.maps.LatLngBounds(first, first);
    for (let i = 1; i < targetPlaces.length; i++) {
      bounds.extend(new naver.maps.LatLng(targetPlaces[i].coords[1], targetPlaces[i].coords[0]));
    }
    map.fitBounds(bounds, { top: 64, right: 56, bottom: 225, left: 56 });
    // Clamp overly wide or overly close auto-zoom
    const z = map.getZoom();
    if (typeof z === "number") {
      if (z < 11) map.setZoom(11);
      if (z > 16) map.setZoom(16);
    }
  } else if (targetPlaces.length === 1) {
    map.setCenter(
      new naver.maps.LatLng(targetPlaces[0].coords[1] - 0.0015, targetPlaces[0].coords[0])
    );
    map.setZoom(15);
  } else {
    map.setCenter(new naver.maps.LatLng(fallbackCenter[1], fallbackCenter[0]));
    map.setZoom(13);
  }
}

export function LocalPlaceLeafletMap({
  regionName,
  industryName,
  exactNaverRegionQuery,
  centerCoords,
  places,
  totalFilteredCount,
  selectedPlaceId,
  compareIds,
  enrichmentProvider,
  onSelectPlace,
  onToggleCompare,
}: {
  regionName: string;
  industryName: string;
  exactNaverRegionQuery?: string;
  centerCoords: [number, number]; // [lng, lat]
  places: RecommendedPlace[];
  totalFilteredCount?: number;
  selectedPlaceId: string | null;
  compareIds: string[];
  enrichmentProvider: "ncp_maps" | "naver_local" | "kakao_local" | "genrank_builtin";
  onSelectPlace: (id: string) => void;
  onToggleCompare: (id: string) => void;
}) {
  const naverContainerRef = useRef<HTMLDivElement | null>(null);
  const naverMapRef = useRef<any>(null);
  const naverMarkersRef = useRef<any[]>([]);

  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletLayerRef = useRef<L.LayerGroup | null>(null);

  const [engine, setEngine] = useState<"loading" | "naver" | "leaflet">(
    NCP_CLIENT_ID && !naverAuthFailedGlobally ? "loading" : "leaflet"
  );
  const [authFallbackHint, setAuthFallbackHint] = useState(false);

  // Only plot places with verified building or verified real neighborhood coordinates!
  // Never stack unlocated places on top of city hall!
  const allLocatedPlaces = useMemo(
    () => places.filter((p) => p.coordAccuracy !== "unlocated"),
    [places]
  );
  // Keep map uncluttered: plot up to 24 top located pins (+ always include the selected place if located)
  const topPlaces = useMemo(() => allLocatedPlaces.slice(0, 24), [allLocatedPlaces]);
  const extraPin = selectedPlaceId && !topPlaces.some((p) => p.id === selectedPlaceId)
    ? allLocatedPlaces.find((p) => p.id === selectedPlaceId)
    : null;
  // Keep the same bounds when switching between pins already on the map.
  const locatedPlaces = useMemo(
    () => extraPin ? [...topPlaces, extraPin] : topPlaces,
    [topPlaces, extraPin]
  );
  const unlocatedCount = places.length - allLocatedPlaces.length;

  const selectedPlace = places.find((p) => p.id === selectedPlaceId) || places[0] || null;

  useEffect(() => {
    if (!NCP_CLIENT_ID || naverAuthFailedGlobally) {
      setEngine("leaflet");
      return;
    }

    let cancelled = false;
    window.navermap_authFailure = () => {
      naverAuthFailedGlobally = true;
      if (!cancelled) {
        setAuthFallbackHint(true);
        setEngine("leaflet");
      }
    };

    loadNaverMapsScript(NCP_CLIENT_ID).then((ok) => {
      if (cancelled) return;
      if (ok && !naverAuthFailedGlobally) {
        setEngine("naver");
      } else {
        setEngine("leaflet");
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // === ENGINE A: Native Naver Dynamic Map v3 ===
  useEffect(() => {
    if (engine !== "naver" || !naverContainerRef.current || !window.naver?.maps) return;
    if (naverMapRef.current) return;

    const naver = window.naver;
    const map = new naver.maps.Map(naverContainerRef.current, {
      center: new naver.maps.LatLng(centerCoords[1], centerCoords[0]),
      zoom: 14,
      zoomControl: true,
      zoomControlOptions: {
        position: naver.maps.Position.TOP_RIGHT,
        style: naver.maps.ZoomControlStyle.SMALL,
      },
      scaleControl: false,
      mapDataControl: false,
    });

    naverMapRef.current = map;

    const authWatchTimer = setTimeout(() => {
      const el = naverContainerRef.current;
      if (
        naverAuthFailedGlobally ||
        (el && /인증이 실패|Authentication Failed|Open API 인증/i.test(el.textContent || ""))
      ) {
        naverAuthFailedGlobally = true;
        setAuthFallbackHint(true);
        setEngine("leaflet");
      }
    }, 1800);

    return () => {
      clearTimeout(authWatchTimer);
      naverMarkersRef.current.forEach((m) => m.setMap(null));
      naverMarkersRef.current = [];
      naverMapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Fit bounds strictly to verified located places
  useEffect(() => {
    if (engine !== "naver" || !naverMapRef.current || !window.naver?.maps) return;
    fitNaverBoundsSafely(naverMapRef.current, window.naver, locatedPlaces, centerCoords);
  }, [engine, regionName, industryName, locatedPlaces, centerCoords]);

  // Render Naver Map custom ranked markers ONLY for genuinely located places
  useEffect(() => {
    if (engine !== "naver" || !naverMapRef.current || !window.naver?.maps) return;
    const naver = window.naver;
    const map = naverMapRef.current;

    naverMarkersRef.current.forEach((m) => m.setMap(null));
    naverMarkersRef.current = [];

    const displayCoords = getDisplayCoords(locatedPlaces);

    if (locatedPlaces.length === 0) {
      const centerPin = new naver.maps.Marker({
        position: new naver.maps.LatLng(centerCoords[1], centerCoords[0]),
        map,
        zIndex: 500,
        icon: {
          content: `<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:#0038FF;color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 8px 20px rgba(0,56,255,0.35);transform:translate(-50%,-100%);white-space:nowrap;font-family:Pretendard Variable,Pretendard,sans-serif;font-size:12px;font-weight:900;">${escapeHtml(regionName)} 중심</div>`,
          anchor: new naver.maps.Point(0, 0),
        },
      });
      naverMarkersRef.current.push(centerPin);
      return;
    }

    locatedPlaces.forEach((place) => {
      const isSelected = place.id === selectedPlace?.id;
      const isCompared = compareIds.includes(place.id);
      const dc = displayCoords.get(place.id) || place.coords;

      const marker = new naver.maps.Marker({
        position: new naver.maps.LatLng(dc[1], dc[0]),
        map,
        zIndex: isSelected ? 1000 : 200 - place.consensusRank * 10,
        icon: {
          content: buildMarkerHtml(place, isSelected, isCompared),
          anchor: new naver.maps.Point(0, 0),
        },
      });

      naver.maps.Event.addListener(marker, "click", () => {
        onSelectPlace(place.id);
      });

      naverMarkersRef.current.push(marker);
    });
  }, [engine, regionName, centerCoords, locatedPlaces, selectedPlace?.id, compareIds, onSelectPlace]);

  // Smooth pan only when selectedPlace has a verified coordinate
  useEffect(() => {
    if (
      engine !== "naver" ||
      !naverMapRef.current ||
      !window.naver?.maps ||
      !selectedPlace ||
      selectedPlace.coordAccuracy === "unlocated"
    ) {
      return;
    }
    const naver = window.naver;
    const z = naverMapRef.current.getZoom();
    // Offset slightly downward depending on zoom so the pin stays clearly above the bottom quick card
    const latOffset = z <= 12 ? 0.009 : z <= 13 ? 0.0045 : z <= 14 ? 0.0024 : 0.0014;
    naverMapRef.current.panTo(
      new naver.maps.LatLng(selectedPlace.coords[1] - latOffset, selectedPlace.coords[0])
    );
  }, [engine, selectedPlace]);

  // === ENGINE B: Seamless Leaflet + OpenStreetMap Fallback ===
  useEffect(() => {
    if (engine !== "leaflet" || !leafletContainerRef.current || leafletMapRef.current) return;

    const map = L.map(leafletContainerRef.current, {
      center: [centerCoords[1], centerCoords[0]],
      zoom: 14,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    L.control.zoom({ position: "topright" }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    leafletLayerRef.current = layer;

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(leafletContainerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      leafletMapRef.current = null;
      leafletLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  useEffect(() => {
    if (engine !== "leaflet") return;
    const map = leafletMapRef.current;
    if (!map) return;

    if (locatedPlaces.length >= 2) {
      const bounds = L.latLngBounds(
        locatedPlaces.map((p) => [p.coords[1], p.coords[0]] as [number, number])
      );
      map.fitBounds(bounds, {
        paddingTopLeft: [56, 62],
        paddingBottomRight: [56, 230],
        maxZoom: 15,
        animate: true,
      });
    } else if (locatedPlaces.length === 1) {
      map.setView([locatedPlaces[0].coords[1] - 0.0015, locatedPlaces[0].coords[0]], 15, {
        animate: true,
      });
    } else {
      map.setView([centerCoords[1], centerCoords[0]], 13, { animate: true });
    }
  }, [engine, regionName, industryName, locatedPlaces, centerCoords]);

  useEffect(() => {
    if (engine !== "leaflet") return;
    const layer = leafletLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const displayCoords = getDisplayCoords(locatedPlaces);

    if (locatedPlaces.length === 0) {
      const icon = L.divIcon({
        className: "citeray-place-marker",
        html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:#0038FF;color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 8px 20px rgba(0,56,255,0.35);transform:translate(-50%,-100%);white-space:nowrap;font-family:Pretendard Variable,Pretendard,sans-serif;font-size:12px;font-weight:900;">${escapeHtml(regionName)} 중심</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([centerCoords[1], centerCoords[0]], { icon, zIndexOffset: 500 }).addTo(layer);
      return;
    }

    locatedPlaces.forEach((place) => {
      const isSelected = place.id === selectedPlace?.id;
      const isCompared = compareIds.includes(place.id);
      const dc = displayCoords.get(place.id) || place.coords;
      const icon = L.divIcon({
        className: "citeray-place-marker",
        html: buildMarkerHtml(place, isSelected, isCompared),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([dc[1], dc[0]], {
        icon,
        zIndexOffset: isSelected ? 1000 : 200 - place.consensusRank * 10,
      });

      marker.on("click", () => {
        onSelectPlace(place.id);
      });

      marker.addTo(layer);
    });
  }, [engine, regionName, centerCoords, locatedPlaces, selectedPlace?.id, compareIds, onSelectPlace]);

  useEffect(() => {
    if (engine !== "leaflet") return;
    const map = leafletMapRef.current;
    if (!map || !selectedPlace || selectedPlace.coordAccuracy === "unlocated") return;
    map.panTo([selectedPlace.coords[1] - 0.002, selectedPlace.coords[0]], {
      animate: true,
      duration: 0.45,
    });
  }, [engine, selectedPlace]);

  const handleFitAll = () => {
    if (engine === "naver" && naverMapRef.current && window.naver?.maps) {
      fitNaverBoundsSafely(naverMapRef.current, window.naver, locatedPlaces, centerCoords);
      return;
    }
    const map = leafletMapRef.current;
    if (!map || locatedPlaces.length === 0) return;
    const bounds = L.latLngBounds(
      locatedPlaces.map((p) => [p.coords[1], p.coords[0]] as [number, number])
    );
    map.fitBounds(bounds, {
      paddingTopLeft: [56, 62],
      paddingBottomRight: [56, 230],
      maxZoom: 15,
      animate: true,
    });
  };

  return (
    <div className="relative isolate flex-1 min-h-[560px] sm:min-h-[620px] bg-[#EFEFE9] overflow-hidden">
      {engine === "naver" && (
        <div
          ref={naverContainerRef}
          role="region"
          aria-label={`${regionName} ${industryName} 네이버 지도 추천 업소 위치`}
          className="w-full h-[560px] sm:h-[620px] z-0"
        />
      )}

      {engine === "leaflet" && (
        <div
          ref={leafletContainerRef}
          role="region"
          aria-label={`${regionName} ${industryName} 추천 업소 위치 지도`}
          className="w-full h-[560px] sm:h-[620px] z-0"
        />
      )}

      {engine === "loading" && (
        <div className="w-full h-[560px] sm:h-[620px] flex items-center justify-center text-xs font-bold text-[#52525B]">
          네이버 지도를 불러오는 중입니다...
        </div>
      )}

      {/* Top-Left Floating Status & Fit Button */}
      <div className="absolute top-3 left-3 z-[400] flex flex-wrap items-center gap-2 pointer-events-none max-w-[calc(100%-64px)]">
        <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-sm border border-[#D4D8E2] shadow-md text-xs font-extrabold text-[#111111]">
          <span
            className={cn(
              "w-2 h-2 rounded-full",
              engine === "naver" ? "bg-[#16A34A]" : "bg-[#FF4D00]"
            )}
            aria-hidden="true"
          />
          <span>
            {regionName} {industryName} · 지도 핀 {locatedPlaces.length}곳 (전체 {totalFilteredCount ?? places.length}곳)
            {engine === "naver" ? " · NAVER 지도" : ""}
          </span>
        </div>

        {locatedPlaces.length > 1 && (
          <button
            type="button"
            onClick={handleFitAll}
            className="pointer-events-auto inline-flex items-center gap-1 h-8 px-3 rounded-full bg-white/95 border border-[#D4D8E2] shadow-md text-xs font-bold text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            전체 핀 보기
          </button>
        )}

        {unlocatedCount > 0 && (
          <span className="pointer-events-auto hidden sm:inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[#FFF8CC]/95 border border-[#FDE047] shadow-sm text-[11px] font-bold text-[#713F12]">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            위치 미확인 {unlocatedCount}곳은 목록에서 확인
          </span>
        )}

        {authFallbackHint && (
          <span
            role="status"
            className="inline-flex items-center px-3 py-1.5 rounded-full bg-white border border-[#D4D8E2] text-[11px] font-bold"
          >
            네이버 지도 연결이 어려워 OpenStreetMap을 표시합니다.
          </span>
        )}
      </div>

      {/* Bottom Floating Selected Place Quick-Decision Card */}
      {selectedPlace ? (
        <div className="absolute bottom-5 left-3 right-3 z-[400] pointer-events-none">
          <div className="pointer-events-auto max-h-[195px] sm:max-h-[275px] overflow-y-auto rounded-[18px] bg-white/97 backdrop-blur-md border-[1.5px] border-[#CFD5E2] p-3 sm:p-4 shadow-[0_18px_40px_-14px_rgba(17,17,17,0.28)] space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FF4D00] text-white text-[11px] font-black">
                    AI 종합 {selectedPlace.consensusRank}위
                  </span>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#EDF1FF] text-[#0038FF] text-[11px] font-extrabold">
                    {selectedPlace.aiCount}개 AI 추천 (
                    {selectedPlace.recommendedBy
                      .slice(0, 3)
                      .map((r) => ENGINE_FRIENDLY_NAME[r.engine])
                      .join(" · ")}
                    )
                  </span>
                  <span
                    className={cn(
                      "hidden sm:inline-flex text-[10px] font-extrabold px-2 py-0.5 rounded-full",
                      selectedPlace.coordAccuracy === "exact"
                        ? "bg-[#ECFDF5] text-[#059669]"
                        : selectedPlace.coordAccuracy === "neighborhood"
                          ? "bg-[#EDF1FF] text-[#0038FF]"
                          : "bg-[#FFF8CC] text-[#854D0E]"
                    )}
                  >
                    {selectedPlace.coordAccuracy === "exact"
                      ? "네이버 실건물 좌표 일치"
                      : selectedPlace.coordAccuracy === "neighborhood"
                        ? "실제 동네(읍·면·동) 위치"
                        : "상세 주소 미확인 · 네이버 지도에서 확인"}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-base sm:text-lg font-black font-display text-[#111111]">
                    {selectedPlace.name}
                  </h3>
                  {(selectedPlace.roadAddress || selectedPlace.locationHint) && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525B]">
                      <MapPin className="w-3.5 h-3.5 text-[#FF4D00] shrink-0" aria-hidden="true" />
                      {selectedPlace.roadAddress || selectedPlace.locationHint}
                    </span>
                  )}
                  {selectedPlace.phone && (
                    <span className="inline-flex items-center gap-1 text-xs font-mono-code font-semibold text-[#52525B]">
                      <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {selectedPlace.phone}
                    </span>
                  )}
                </div>
              </div>

              <Button
                variant={compareIds.includes(selectedPlace.id) ? "cobalt" : "secondary"}
                size="sm"
                onClick={() => onToggleCompare(selectedPlace.id)}
              >
                {compareIds.includes(selectedPlace.id) ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    비교 담김
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    비교 담기
                  </>
                )}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedPlace.highlightTags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-full bg-[#FFF8CC] border border-[#FDE047] text-[11px] font-extrabold text-[#713F12]"
                >
                  {tag}
                </span>
              ))}
            </div>

            <p className="hidden sm:block text-[13px] text-[#262626] font-medium leading-relaxed break-keep">
              <strong className="text-[#0038FF] font-extrabold mr-1.5">AI 답변 요약</strong>
              {selectedPlace.aiVerdict || selectedPlace.reasons[0]?.summary || selectedPlace.bestFor}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#ECEEF4]">
              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={selectedPlace.externalLinks.naverMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-[9px] bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D] transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                  네이버 지도 보기
                </a>
                {selectedPlace.externalLinks.officialUrl && (
                  <a
                    href={selectedPlace.externalLinks.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-[9px] bg-[#FAF9F6] border border-[#D4D8E2] text-[#111111] text-xs font-bold hover:border-[#0038FF] hover:text-[#0038FF] transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    공식 사이트
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>

              <span className="hidden sm:inline text-[10px] font-bold text-[#059669]">
                {enrichmentProvider === "ncp_maps"
                  ? "NAVER Cloud Maps Geocoding 실좌표 적용"
                  : enrichmentProvider === "naver_local"
                    ? "네이버 지역 검색 실좌표 적용"
                    : "네이버 지도에서 상세 위치·영업시간 확인"}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute bottom-3 left-3 right-3 z-[400] pointer-events-none">
          <div className="pointer-events-auto rounded-[16px] bg-white/96 backdrop-blur-md border-[1.5px] border-[#CFD5E2] p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-black text-[#111111]">
                {regionName} 중심 지도를 표시 중입니다
              </div>
              <p className="text-[11px] text-[#52525B] font-medium">
                {regionName} {industryName} 상세 업소 목록은 네이버 지도에서 바로 확인하실 수 있어요.
              </p>
            </div>
            <a
              href={`https://map.naver.com/p/search/${encodeURIComponent(exactNaverRegionQuery || `${regionName} ${industryName}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 h-8 px-3 rounded-[9px] bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D]"
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              네이버 지도 검색
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
