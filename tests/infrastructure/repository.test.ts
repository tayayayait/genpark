import { afterEach, describe, it, expect, vi } from "vitest";
import {
  getBrandXRay,
  getGenRankSupportCatalog,
  getHomeDashboardData,
  getLocalMapView,
  getLocalRegionsMap,
  resolveDefaultBrandForCategory,
  searchCatalog,
} from "@/infrastructure/genrank/repository";
import { GENRANK_SOURCE_TYPES } from "@/domain/types";
import { enrichPlacesWithNcpGeocode } from "@/infrastructure/places/ncp-geocode";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GenRank Snapshot Repository Integration (Zero-API-Call Serving)", () => {
  it("builds full BrandXRayResponse for Toss from real GenRank API v2 snapshot", async () => {
    const xray = await getBrandXRay("토스");
    expect(xray).not.toBeNull();
    expect(xray!.brand).toBe("토스");
    expect(xray!.engines.length).toBe(6);
    expect(xray!.summary.consensusScore).toBeGreaterThanOrEqual(0);
    expect(xray!.summary.consensusScore).toBeLessThanOrEqual(100);
    expect(xray!.siteAudit?.host).toBe("toss.im");
    expect(xray!.geoPrescriptions.length).toBeGreaterThanOrEqual(1);
    expect(xray!.engines.some((e) => e.citations.length > 0)).toBe(true);
    expect(xray!.engines[0].questionSlug).toBe("personal-finance-apps-ko");
    expect(xray!.weeklyAttribution.addedDomains).toEqual([]);
    expect(xray!.weeklyAttribution.droppedDomains).toEqual([]);
    expect(xray!.competitorSlug).toBe("카카오뱅크");
    expect(xray!.citationGaps.length).toBeGreaterThan(0);
    expect(xray!.citationGaps.every((gap) => gap.engines.length === 0)).toBe(true);
    expect(xray!.summary.overallSignificance).toBe("unranked");

    // Full platform coverage (6 active + 2 recent 4w SERP + 6 archived provider families = 14)
    expect(xray!.allPlatforms.length).toBe(14);
    expect(xray!.allPlatforms.filter((p) => p.status === "active").length).toBe(6);
    expect(xray!.allPlatforms.filter((p) => p.status === "recent_4w").length).toBe(2);
    expect(xray!.allPlatforms.some((p) => p.id === "google_ai_mode" && p.trials > 0)).toBe(true);
    expect(xray!.allPlatforms.some((p) => p.id === "bing_copilot" && p.trials > 0)).toBe(true);
    expect(xray!.allPlatforms.some((p) => p.id === "perplexity")).toBe(true);
    expect(xray!.allPlatforms.some((p) => p.id === "grok")).toBe(true);
    expect(xray!.allPlatforms.some((p) => p.id === "meta_ai")).toBe(true);
    expect(xray!.allPlatforms.some((p) => p.id === "deepseek")).toBe(true);

    // Full brand categories, brand sources, and all 9 GenRank source types
    expect(xray!.brandCategories.length).toBeGreaterThanOrEqual(30);
    expect(xray!.brandSources.length).toBeGreaterThanOrEqual(10);
    expect(xray!.sourceTypeSummary.length).toBe(GENRANK_SOURCE_TYPES.length);
    expect(xray!.topQuestions.length).toBeGreaterThanOrEqual(10);
  });

  it("accurately classifies unrecommended platforms (e.g. Kia EV3 on Microsoft Copilot)", async () => {
    const ev3 = await getBrandXRay("기아-ev3");
    expect(ev3).not.toBeNull();
    const copilot = ev3!.allPlatforms.find((p) => p.id === "bing_copilot");
    expect(copilot).toBeDefined();
    expect(copilot!.trials).toBeGreaterThan(0);
    expect(copilot!.mentions).toBe(0);
    expect(copilot!.recommended).toBe("not_recommended");
  });

  it("exposes complete GenRank support catalog (12 L1 + 88 L2 categories, 9 source types, category brand resolution)", () => {
    const catalog = getGenRankSupportCatalog();
    expect(catalog.l1Categories.length).toBe(12);
    expect(catalog.l2Categories.length).toBe(88);
    expect(catalog.loadedCategoriesCount).toBe(100);
    expect(catalog.totalCategoriesInIndex).toBeGreaterThanOrEqual(600);
    expect(catalog.globalSourceTypes.length).toBe(9);
    expect(catalog.globalTopDomains.length).toBeGreaterThanOrEqual(20);
    expect(catalog.totalModelsTracked).toBe(32);

    const fashionDefault = resolveDefaultBrandForCategory("products-fashion");
    expect(fashionDefault).toBeTruthy();
  });

  it("loads all 75 active Korean measured regions and live Gangnam dental breakdown", async () => {
    const mapData = await getLocalRegionsMap("services-health-dental", "seoul-gangnam");
    expect(mapData.totalRegions).toBe(75);
    expect(mapData.selectedRegion.slug).toBe("seoul-gangnam");
    expect(mapData.selectedRegion.hasLiveDetail).toBe(true);
    expect(mapData.selectedRegion.isDisputed).toBe(true);
    expect(mapData.selectedRegion.questionSlug).toBe("services-health-dental--seoul-gangnam");
    expect(Object.keys(mapData.selectedRegion.topBrandsByEngine).length).toBeGreaterThanOrEqual(4);
  });

  it("does not invent disagreement or citation percentages for regions without answers", async () => {
    const map = await getLocalRegionsMap();
    const missing = map.regions.filter((region) => !region.hasLiveDetail);
    expect(missing.length).toBeGreaterThan(0);
    for (const region of missing) {
      expect(region.isDisputed).toBe(false);
      expect(region.disputeScore).toBe(0);
      expect(Object.values(region.channelBreakdown).every((value) => value === 0)).toBe(true);
      expect(region.questionSlug).toBeUndefined();
    }
    expect(map.disputedCount).toBeLessThanOrEqual(map.liveMeasuredCount);
  });

  it("derives the home example from regional first choices", async () => {
    const home = await getHomeDashboardData();
    const { selectedRegion } = await getLocalMapView();
    const winners = Object.values(selectedRegion.topBrandsByEngine).map((rows) => rows[0].brand);
    expect(home.showcaseQuestion.slug).toBe(selectedRegion.questionSlug);
    expect(home.showcaseQuestion.summary).toBe(
      `${winners.length}개 AI가 1위로 꼽은 곳은 ${new Set(winners).size}곳`
    );
  });

  it("never substitutes a whole category for a missing competitor overview", async () => {
    const report = await getBrandXRay("올리브영");
    expect(report?.citationGaps).toEqual([]);
  });

  it("searches brands, categories, and 75 regions instantaneously", async () => {
    const res = await searchCatalog("강남");
    expect(res.regions.some((r) => r.slug === "seoul-gangnam")).toBe(true);

    const home = await getHomeDashboardData();
    expect(home.stats.activeRegions).toBe(75);
    expect(home.featuredBrands.length).toBeGreaterThanOrEqual(8);
  });

  it("keeps selected places and all national pins while omitting repeated place lists", async () => {
    const view = await getLocalMapView();
    const full = await getLocalRegionsMap();
    expect(view.pendingCoordinates).toBe(false);
    expect(view.selectedRegion).toEqual(full.selectedRegion);
    expect(view.regions).toHaveLength(full.regions.length);
    for (const [index, pin] of view.regions.entries()) {
      expect(full.regions[index]).toMatchObject(pin);
      expect(pin).not.toHaveProperty("recommendedPlaces");
      expect(pin).not.toHaveProperty("topBrandsByEngine");
    }
    expect(full.regions.find((r) => r.slug === "seoul-gangnam")?.recommendedPlaces.length).toBeGreaterThan(0);
    expect(JSON.stringify(view).length).toBeLessThan(JSON.stringify(full).length / 2);
  });

  it("serves a preview without waiting for uncached geocoding or remote brand search", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NCP_MAPS_CLIENT_ID", "test-client");
    vi.stubEnv("NCP_MAPS_CLIENT_SECRET", "test-placeholder");
    vi.stubEnv("GENRANK_API_KEY", "test-placeholder");
    const { selectedRegion } = await getLocalMapView();
    const onCacheMiss = vi.fn();
    const preview = await enrichPlacesWithNcpGeocode({
      regionSlug: selectedRegion.slug,
      province: selectedRegion.province,
      regionName: selectedRegion.regionName,
      regionShortName: selectedRegion.shortName,
      districtCenter: selectedRegion.coords,
      places: [{
        ...selectedRegion.recommendedPlaces[0],
        name: "테스트업소",
        rawLocationContext: "서울특별시 강남구 테헤란로 98765",
      }],
      onCacheMiss,
    });
    expect(onCacheMiss).toHaveBeenCalled();
    expect(preview.places[0]).not.toHaveProperty("rawLocationContext");
    const local = await searchCatalog("강남", true);
    expect(local.regions.some((r) => r.slug === "seoul-gangnam")).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
