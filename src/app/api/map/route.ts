import { NextRequest, NextResponse } from "next/server";
import { getLocalMapView, getLocalRegionsMap, LOCAL_INDUSTRIES } from "@/infrastructure/genrank/repository";
import { getGlobalQuotaGuard } from "@/infrastructure/genrank/quota-guard";

const VALID_INDUSTRIES = new Set<string>(LOCAL_INDUSTRIES.map((i) => i.key));

export async function GET(request: NextRequest) {
  const rawIndustry = request.nextUrl.searchParams.get("industry") || "services-health-dental";
  const industry = VALID_INDUSTRIES.has(rawIndustry) ? rawIndustry : "services-health-dental";
  const region = request.nextUrl.searchParams.get("region") || "seoul-gangnam";

  const view = request.nextUrl.searchParams.get("view");
  if (view === "coordinates") {
    const data = await getGlobalQuotaGuard().singleflight(
      `map-coordinates:${industry}:${region}`,
      () => getLocalMapView(industry, region, false)
    );
    return NextResponse.json(data.selectedRegion, {
      headers: { "Cache-Control": "public, max-age=120" },
    });
  }
  const data = view === "map"
    ? await getLocalMapView(industry, region)
    : await getLocalRegionsMap(industry, region);
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "pendingCoordinates" in data && data.pendingCoordinates
        ? "no-store"
        : "public, max-age=120, stale-while-revalidate=600",
    },
  });
}
