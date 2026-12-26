import { describe, it, expect } from "vitest";
import {
  cleanReasonLead,
  extractEntityContextFromText,
  extractEntityReasonFromText,
  extractLocationHint,
  extractPhoneNumber,
  extractPlaceHighlightTags,
  trimToCompleteSentence,
} from "@/domain/place-insights";
import {
  extractNeighborhoodCandidate,
  extractRoadAddressCandidate,
} from "@/infrastructure/places/ncp-geocode";
import { parseNaverWgs84Coords } from "@/infrastructure/places/naver-local";
import {
  KOREA_MACRO_REGIONS,
  KOREA_REGION_GEO,
  findNearestKoreanRegion,
  getMacroRegionIdForProvince,
} from "@/domain/korea-region-coords";
import {
  KOREAN_ADMIN_DISTRICTS,
  KOREAN_PROVINCES,
  buildFullRegionSearchQuery,
  findNearestAdminDistrict,
  formatDistrictButtonLabel,
  getAdminDistrictBySlug,
  getDistrictsByProvince,
  matchesKoreanKeywordBoundary,
  resolveSmartSearchDestination,
  searchAllKoreanAdminDistricts,
} from "@/domain/korea-admin-regions";
import { getBrandXRay, getLocalRegionsMap } from "@/infrastructure/genrank/repository";

describe("Practical Place & Brand Recommendation Reason Extractor", () => {
  it("extracts structured reasons from markdown tables, bullets, and nested sub-bullets", () => {
    const tableText = `
| 치과명 | 주요 특징 | 위치/접근성 |
|---|---|---|
| 강남레옹치과 | 가격 합리적, 의사/치위생사 친절, 야간 진료 가능 | 강남역 10번 출구 도보 3분 |
`;
    const tableReason = extractEntityReasonFromText(tableText, "강남레옹치과");
    expect(tableReason).toContain("가격 합리적");
    expect(tableReason).toContain("강남역 10번 출구");

    const nestedText = `
* **강남새로치과의원**
  * **특징:** 분야별 전문의 협진 시스템이 잘 갖춰져 있습니다.
  * **추천:** 과잉 진료 없이 정직한 진료를 원하시는 분께 적합합니다.
`;
    const nestedReason = extractEntityReasonFromText(nestedText, "강남새로치과");
    expect(nestedReason).toContain("전문의 협진");
    expect(nestedReason).toContain("과잉 진료");
  });

  it("detects practical decision tags and subway/neighborhood location hints", () => {
    const sample =
      "역삼동 테헤란로에 위치하며 월·목요일 야간 진료(21시까지)와 토·일 주말 진료, 무료 주차를 지원합니다. 과잉 진료 없는 전문의 협진 병원입니다.";
    const tags = extractPlaceHighlightTags(sample, 5);
    expect(tags).toContain("야간 진료");
    expect(tags).toContain("주말·일요일");
    expect(tags).toContain("전문의 협진");
    expect(tags).toContain("과잉진료 없음");

    expect(extractLocationHint("강남역 10번 출구 도보 3분 거리에 위치합니다.")).toContain(
      "강남역 10번 출구"
    );
  });

  it("populates rich RecommendedPlace cards with exact NCP-geocoded coords and road addresses for Gangnam dental", async () => {
    const mapData = await getLocalRegionsMap("services-health-dental", "seoul-gangnam");
    const places = mapData.selectedRegion.recommendedPlaces;
    expect(places.length).toBeGreaterThanOrEqual(5);
    expect(mapData.selectedRegion.enrichmentProvider).toBe("ncp_maps");
    // Multi-AI consensus places should rank near the top with exact NCP building coords
    expect(places[0].aiCount).toBeGreaterThanOrEqual(2);
    expect(places[0].coordAccuracy).toBe("exact");
    expect(places[0].roadAddress).toContain("서울특별시");
    expect(places[0].highlightTags.length).toBeGreaterThanOrEqual(1);
    expect(places[0].reasons.length).toBeGreaterThanOrEqual(1);
    expect(places[0].externalLinks.naverMapUrl).toContain("map.naver.com");
    expect(places[0].externalLinks.kakaoMapUrl).toContain("kakao.com");
    expect(places[0].coords[0]).toBeGreaterThan(126.9);
    expect(places[0].coords[1]).toBeGreaterThan(37.4);

    // Every local place aiVerdict must end cleanly on a complete sentence without duplicate "추천"
    for (const p of places.slice(0, 10)) {
      expect(p.aiVerdict).toBeTruthy();
      expect(p.aiVerdict!).not.toContain("추천으로 추천");
      expect(p.aiVerdict!).not.toContain("추천에 해당");
      expect(p.aiVerdict!).toMatch(/[.!?…]$/);
    }

    // Sentence trimmer must never cut mid-syllable like "안내돼 있습니"
    const trimmed = trimToCompleteSentence(
      "원평동 중앙로 일대에 위치합니다. 남성 커트는 15,000원, 여성 커트는 18,000원이며, 펌은 55,000원으로 안내돼 있습니다.",
      56
    );
    expect(trimmed).toBe("원평동 중앙로 일대에 위치합니다.");
    expect(trimToCompleteSentence("공개된 가격은 성인컷 1만 8천 원부터예요", 100)).toBe(
      "공개된 가격은 성인컷 1만 8천 원부터예요."
    );
  });

  it("populates practical BrandDecisionInsights with rich AI finalVerdict for Toss, Olive Young, and Kia EV3", async () => {
    const xray = await getBrandXRay("토스");
    expect(xray).not.toBeNull();
    expect(xray!.decisionInsights.headline.length).toBeGreaterThan(20);
    expect(xray!.decisionInsights.strengthTags.length).toBeGreaterThanOrEqual(2);
    expect(xray!.decisionInsights.engineReasons.length).toBeGreaterThanOrEqual(2);
    expect(xray!.decisionInsights.alternatives.length).toBeGreaterThanOrEqual(1);
    expect(xray!.decisionInsights.finalVerdict.whyRecommended.length).toBeGreaterThanOrEqual(2);
    expect(xray!.decisionInsights.finalVerdict.recommendedFor.length).toBeGreaterThan(15);
    expect(xray!.decisionInsights.finalVerdict.watchOut.length).toBeGreaterThan(15);
    expect(xray!.decisionInsights.finalVerdict.oneLineVerdict).not.toContain(")(");
    expect(xray!.decisionInsights.finalVerdict.whyRecommended.join(" ")).not.toContain("ChatGPT은");
    expect(xray!.decisionInsights.finalVerdict.whyRecommended.join(" ")).toContain("ChatGPT는");

    // Even brands without cached raw question text (like 올리브영 & 기아 EV3) must synthesize concrete verdicts, NEVER generic boilerplate!
    const olive = await getBrandXRay("올리브영");
    expect(olive).not.toBeNull();
    expect(olive!.decisionInsights.finalVerdict.oneLineVerdict).not.toContain("핵심 후보로 꾸준히 꼽히는 브랜드입니다");
    expect(olive!.decisionInsights.finalVerdict.oneLineVerdict).not.toContain(")(");
    expect(olive!.decisionInsights.finalVerdict.whyRecommended.length).toBe(3);
    expect(olive!.decisionInsights.finalVerdict.whyRecommended.join(" ")).toContain("glowpick.com");
    expect(olive!.decisionInsights.finalVerdict.whyRecommended.join(" ")).not.toContain(")과 ");
    expect(olive!.decisionInsights.finalVerdict.recommendedFor).toContain("쇼핑 앱");

    const ev3 = await getBrandXRay("기아-ev3");
    expect(ev3).not.toBeNull();
    expect(ev3!.decisionInsights.finalVerdict.whyRecommended.length).toBe(3);
    expect(ev3!.decisionInsights.finalVerdict.oneLineVerdict).toContain("전기차");
  });

  it("parses Naver Local Search API WGS84*1e7 coordinates and rejects invalid/legacy values", () => {
    const gangnam = parseNaverWgs84Coords("1270276000", "374979000");
    expect(gangnam).toEqual([127.0276, 37.4979]);

    // Legacy TM128 values should safely return null rather than placing markers in the ocean
    expect(parseNaverWgs84Coords("309947", "552092")).toBeNull();
    expect(parseNaverWgs84Coords("", "")).toBeNull();
  });

  it("extracts indented continuation road addresses, phones, and non-Seoul neighborhoods without duplicate reason prefix", () => {
    const gptBlock = `
- **교정이나 여러 진료과 협진이 필요하면 — 구미미르치과병원**
  형곡동 신시로 69, **054-451-2000**. 교정과·소아치과·임플란트 등 진료 분야가 나뉘어 있습니다.
- **구미365치과 (고아읍 문성리)**
  - 추천 이유. 365일 연중무휴로 운영하여 직장인에게 편리합니다.
`;
    const mir = extractEntityContextFromText(gptBlock, "구미미르치과병원", "구미");
    expect(extractRoadAddressCandidate(mir.fullContext)).toBe("신시로 69");
    expect(extractPhoneNumber(mir.fullContext)).toBe("054-451-2000");

    const gumi365 = extractEntityContextFromText(gptBlock, "구미365치과의원", "구미");
    expect(gumi365.reason).not.toMatch(/^추천 이유/);
    expect(extractNeighborhoodCandidate(gumi365.fullContext)).toBe("고아읍 문성리");
    expect(cleanReasonLead("추천 이유. 365일 연중무휴")).toBe("365일 연중무휴");
  });

  it("prevents road-number backtracking, false-positive Korean verbs/particles, and cross-business address contamination", () => {
    // 1. Road numbers followed by Korean particles must NEVER truncate digits (e.g. 논현로 406에 -> 논현로 406, NOT 논현로 40)
    expect(extractRoadAddressCandidate("논현로 406에 있고 회원 전용으로 24시간 운영")).toBe("논현로 406");
    expect(extractRoadAddressCandidate("구미시 역전로 6-1에 위치하며 인동중앙로 54-9에 본점")).toBe("역전로 6-1");
    expect(extractRoadAddressCandidate("산동읍 신당1로 30 탑스퀘어")).toBe("신당1로 30");
    // West-road names ending in 서로 (둔산서로, 상사서로) must be preserved
    expect(extractRoadAddressCandidate("서구 둔산서로 95 을지대학병원")).toBe("둔산서로 95");
    expect(extractRoadAddressCandidate("구미시 상사서로 33-7 상모굿팔레스")).toBe("상사서로 33-7");
    // Korean particles ending in 으로/로 before numbers must NEVER match as road names
    expect(extractRoadAddressCandidate("회원 전용으로 24시간 운영, 기준으로 77곳 조사")).toBeNull();

    // 2. Korean verbs ending in 면 (알려주시면, 찾는다면, 구강악안면) must NEVER block real neighborhoods
    expect(
      extractNeighborhoodCandidate("원하는 조건을 알려주시면 구강악안면외과 전문의가 있는 형곡동 치과를 안내합니다.")
    ).toBe("형곡동");
    expect(extractLocationHint("찾는다면 둔산동과 유성 일대를 확인하세요.")).toBe("둔산동");

    // 3. Cross-entity isolation: 스테이550 must NOT steal 하스커피's address, and 더리턴피부과 must NOT steal 아이엠피부과's dong
    const multiCafeText = `
- **하스커피**: 옥계신당로5안길 14-5에 위치하며 스테이550과 함께 데이트 코스로 인기입니다.
- **스테이550**: 송정동 송정대로 102-1에 위치한 모던한 대형 카페입니다.
`;
    const stay = extractEntityContextFromText(multiCafeText, "스테이550", "구미");
    expect(extractRoadAddressCandidate(stay.fullContext)).toBe("송정대로 102-1");

    const slashClinicText = `
- 아이엠피부과의원 (서구 탄방동) / 더리턴피부과의원 (유성구 원신흥동)
`;
    const theReturn = extractEntityContextFromText(slashClinicText, "더리턴피부과의원", "대전");
    expect(extractNeighborhoodCandidate(theReturn.fullContext)).toBe("원신흥동");
  });

  it("extracts industry-tailored tags for hair, cafe, gym, oriental, orthopedics, and english academies", () => {
    const hairTags = extractPlaceHighlightTags(
      "1인샵 프라이빗 공간에서 레이어드컷, 빌드펌, 뿌리염색, 손상모 복구 클리닉을 합리적 가격에 제공합니다.",
      5,
      "services-beauty-hair"
    );
    expect(hairTags).toContain("펌·레이어드");
    expect(hairTags).toContain("염색·퍼스널컬러");
    expect(hairTags).toContain("1인샵·프라이빗");
    expect(hairTags).toContain("두피·모발 클리닉");

    const cafeTags = extractPlaceHighlightTags(
      "넓은 잔디 정원과 분수대가 있는 대형 베이커리 카페로 데이트 코스와 크레이프 디저트가 인기입니다.",
      4,
      "places-cafes"
    );
    expect(cafeTags).toContain("대형·정원·뷰");
    expect(cafeTags).toContain("디저트·베이커리");
    expect(cafeTags).toContain("데이트·감성");

    const gymTags = extractPlaceHighlightTags(
      "연중무휴 24시간 운영하며 GYM80 명품 머신, 1:1 PT 코칭, 스파·사우나를 갖추고 있습니다.",
      4,
      "services-fitness-gyms"
    );
    expect(gymTags).toContain("24시간 운영");
    expect(gymTags).toContain("PT·맞춤 코칭");
    expect(gymTags).toContain("사우나·샤워시설");
  });

  it("maps all 75 regions into 7 nationwide macro blocks, resolves GPS nearest region, and handles unpublished pairs gracefully", async () => {
    const allRegions = Object.values(KOREA_REGION_GEO);
    expect(allRegions.length).toBe(75);
    const validMacroIds = new Set(KOREA_MACRO_REGIONS.map((m) => m.id));
    for (const r of allRegions) {
      expect(validMacroIds.has(getMacroRegionIdForProvince(r.province))).toBe(true);
    }

    expect(findNearestKoreanRegion(128.344, 36.119).region.slug).toBe("gumi");
    expect(findNearestKoreanRegion(127.148, 35.824).region.slug).toBe("jeonju");
    expect(findNearestKoreanRegion(126.531, 33.499).region.slug).toBe("jeju");

    // Unpublished industry pair (seoul-dobong + english) cleanly flags unpublished_industry and offers nearby published hubs
    const fallbackData = await getLocalRegionsMap("services-education-english", "seoul-dobong");
    expect(fallbackData.selectedRegion.requestedAdmin?.slug).toBe("seoul-dobong");
    expect(fallbackData.selectedRegion.requestedAdmin?.coverageMode).toBe("unpublished_industry");
    expect(fallbackData.selectedRegion.requestedAdmin?.distanceKm).toBeLessThan(15);
    expect(fallbackData.selectedRegion.nearbyAvailableRegions?.length).toBeGreaterThanOrEqual(1);
  });

  it("exposes strictly the 75 active GenRank-supported regions across all 17 provinces with clean search and 20+ expanded places", async () => {
    // 1. Official 17 provinces & exact 1:1 match with all 75 active GenRank measured regions (0 unmeasured dead entries)
    expect(KOREAN_PROVINCES.length).toBe(17);
    expect(KOREAN_ADMIN_DISTRICTS.length).toBe(75);
    for (const d of KOREAN_ADMIN_DISTRICTS) {
      expect(KOREA_REGION_GEO[d.genrankSlug]).toBeDefined();
    }

    // Daejeon & Gyeongbuk show ONLY GenRank-measured regions (zero unmeasured regions like 유성구/안동시/영주시)
    expect(getDistrictsByProvince("daejeon").map((d) => d.slug)).toEqual(["daejeon", "daejeon-dunsan"]);
    expect(getDistrictsByProvince("gyeongbuk").map((d) => d.slug)).toEqual(["pohang", "gumi"]);
    expect(getAdminDistrictBySlug("gb-andong")).toBeNull();
    expect(getAdminDistrictBySlug("gb-yeongju")).toBeNull();

    // Autocomplete finds supported regions & commercial hubs (둔산, 서면, 송도, 분당, 구미)
    expect(searchAllKoreanAdminDistricts("둔산")[0]?.slug).toBe("daejeon-dunsan");
    expect(searchAllKoreanAdminDistricts("서면")[0]?.slug).toBe("busan-seomyeon");
    expect(searchAllKoreanAdminDistricts("송도")[0]?.slug).toBe("incheon-songdo");
    expect(searchAllKoreanAdminDistricts("분당")[0]?.slug).toBe("gg-bundang");

    // GPS nearest resolves cleanly to closest GenRank-supported region (e.g. Andong/Gimcheon area -> gumi)
    expect(findNearestAdminDistrict(128.344, 36.119).district.slug).toBe("gumi");

    // 2. Expanded place count (NO 10-place cap!): Gangnam dental returns 20+ places from snapshot alone
    const gangnam = await getLocalRegionsMap("services-health-dental", "seoul-gangnam");
    expect(gangnam.selectedRegion.requestedAdmin?.coverageMode).toBe("direct");
    expect(gangnam.selectedRegion.recommendedPlaces.length).toBeGreaterThanOrEqual(20);
    expect(gangnam.selectedRegion.recommendedPlaces.length).toBeLessThanOrEqual(60);

    // 3. Smart natural-language search routing from Home search bar
    expect(resolveSmartSearchDestination("구미 미용실")).toBe(
      "/map?industry=services-beauty-hair&region=gumi"
    );
    expect(resolveSmartSearchDestination("분당 카페")).toBe(
      "/map?industry=places-cafes&region=gg-bundang"
    );
    expect(resolveSmartSearchDestination("둔산 치과")).toBe(
      "/map?industry=services-health-dental&region=daejeon-dunsan"
    );
    expect(resolveSmartSearchDestination("토스")).toBe("/xray?brand=%ED%86%A0%EC%8A%A4");

    // 4. Disambiguated duplicate place names, legacy renamed provinces, single-district Sejong, & metro-all nodes
    expect(getAdminDistrictBySlug("seoul-jung")?.displayName).toBe("서울 중구");
    expect(getAdminDistrictBySlug("seoul-gangseo")?.displayName).toBe("서울 강서구");
    expect(buildFullRegionSearchQuery(getAdminDistrictBySlug("sejong")!, "치과")).toBe(
      "세종특별자치시 치과"
    );
    expect(buildFullRegionSearchQuery(getAdminDistrictBySlug("daejeon")!, "치과")).toBe(
      "대전광역시 치과"
    );

    // Legacy renamed province queries still resolve accurately to supported GenRank hubs
    expect(resolveSmartSearchDestination("강원도 춘천 치과")).toBe(
      "/map?industry=services-health-dental&region=chuncheon"
    );
    expect(resolveSmartSearchDestination("전라북도 전주 카페")).toBe(
      "/map?industry=places-cafes&region=jeonju"
    );
    expect(resolveSmartSearchDestination("광주광역시")).toBe(
      "/map?industry=services-health-dental&region=gwangju"
    );
    expect(resolveSmartSearchDestination("세종시")).toBe(
      "/map?industry=services-health-dental&region=sejong"
    );

    // Korean word-boundary guard & renamed-province road extraction
    expect(matchesKoreanKeywordBoundary("인천광역시 남동구 구월동", "동구")).toBe(false);
    expect(matchesKoreanKeywordBoundary("인천광역시 동구 송림동", "동구")).toBe(true);
    expect(extractRoadAddressCandidate("전북특별자치도 전주시 완산구 홍산로 245에 위치")).toBe(
      "전북특별자치도 전주시 완산구 홍산로 245"
    );
    expect(extractRoadAddressCandidate("강원도 춘천시 중앙로 12에 위치")).toBe(
      "강원도 춘천시 중앙로 12"
    );
    expect(extractRoadAddressCandidate("세종특별자치시 한누리대로 2130에 위치")).toBe(
      "세종특별자치시 한누리대로 2130"
    );

    // Button label formatter prevents duplicated province prefixes
    expect(formatDistrictButtonLabel("대전", "대전 전체")).toEqual({ prefix: null, label: "대전 전체" });
    expect(formatDistrictButtonLabel("세종", "세종특별자치시")).toEqual({
      prefix: null,
      label: "세종특별자치시",
    });
    expect(formatDistrictButtonLabel("대전", "서구 (둔산)")).toEqual({
      prefix: "대전",
      label: "서구 (둔산)",
    });
  });
});
