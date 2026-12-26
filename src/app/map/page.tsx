import type { Metadata } from "next";
import { getLocalMapView, LOCAL_INDUSTRIES } from "@/infrastructure/genrank/repository";
import { getAdminDistrictBySlug } from "@/domain/korea-admin-regions";
import { MapClient } from "@/components/map/MapClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ region?: string; industry?: string }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const region = params.region || "seoul-gangnam";
  const industry = params.industry || "services-health-dental";
  const ind = LOCAL_INDUSTRIES.find((i) => i.key === industry) || LOCAL_INDUSTRIES[0];
  const admin = getAdminDistrictBySlug(region);
  const regionLabel = admin ? admin.displayName : "전국 17개 시·도";
  return {
    title: `${regionLabel} ${ind.name} AI 추천 지도 · 전국 75개 지역 탐색`,
    description: `대한민국 17개 시·도 75개 주요 거점의 ChatGPT·네이버 AI·Gemini ${ind.name} 추천 이유와 실제 지도 위치 비교`,
    openGraph: {
      title: `우리 동네 AI 1위는? ${regionLabel} ${ind.name} 추천 지도`,
      images: [
        {
          url: `/api/og/region?region=${encodeURIComponent(region)}&industry=${encodeURIComponent(ind.key)}`,
          width: 1200,
          height: 630,
        },
      ],
    },
  };
}

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ region?: string; industry?: string }>;
}) {
  const params = await searchParams;
  const industry = params.industry || "services-health-dental";
  const region = params.region || "seoul-gangnam";
  const initialData = await getLocalMapView(industry, region);

  return <MapClient key={JSON.stringify([industry, region])} initialData={initialData} />;
}
