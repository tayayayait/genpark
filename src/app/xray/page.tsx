import type { Metadata } from "next";
import { Suspense } from "react";
import {
  getBrandXRay,
  getFeaturedBrandsList,
  getGenRankSupportCatalog,
  resolveDefaultBrandForCategory,
} from "@/infrastructure/genrank/repository";
import { XRayClient } from "@/components/xray/XRayClient";
import RouteLoading from "@/components/layout/RouteLoading";
import { sanitizeSearchQuery } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; category?: string }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const resolvedBrand =
    sanitizeSearchQuery(params.brand || "") ||
    (params.category ? resolveDefaultBrandForCategory(params.category) : null);

  if (!resolvedBrand) {
    return {
      title: "AI 추천 분석 · 브랜드 선택",
      description:
        "분석할 브랜드를 검색하거나 GenRank 12개 대분류·100개 분야의 대표 브랜드를 선택해 전체 AI 플랫폼 추천 근거를 확인해 보세요.",
    };
  }

  const ogUrl = `/api/og/brand?brand=${encodeURIComponent(resolvedBrand)}`;
  return {
    title: `${resolvedBrand} AI 추천 원인 분석`,
    description: `${resolvedBrand}의 전체 AI 플랫폼 추천률, 출처 유형, 측정 분야, 실제 답변 원문 근거 및 개선 체크리스트 리포트`,
    openGraph: {
      title: `${resolvedBrand} AI 추천 성적표 | CiteRay`,
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
  };
}

export default async function XRayPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; category?: string }>;
}) {
  const params = await searchParams;
  const explicitBrand = sanitizeSearchQuery(params.brand || "");
  const brandQuery =
    explicitBrand ||
    (params.category ? resolveDefaultBrandForCategory(params.category) : null) ||
    "";
  const featured = getFeaturedBrandsList();
  const report = <Report brand={brandQuery} category={params.category} featured={featured} />;

  // Send snapshot reports in the first HTML response. Only remote lookups need a fallback.
  if (!brandQuery || featured.some((item) => item.slug === brandQuery || item.name === brandQuery)) {
    return report;
  }
  return <Suspense fallback={<RouteLoading />}>{report}</Suspense>;
}

async function Report({
  brand,
  category,
  featured,
}: {
  brand: string;
  category?: string;
  featured: ReturnType<typeof getFeaturedBrandsList>;
}) {
  const initialData = brand ? await getBrandXRay(brand, category) : null;
  return (
    <XRayClient
      initialBrand={brand}
      initialData={initialData}
      featuredBrands={featured}
      supportCatalog={getGenRankSupportCatalog()}
    />
  );
}
