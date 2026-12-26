import { NextRequest, NextResponse } from "next/server";
import {
  getBrandXRay,
  getFeaturedBrandsList,
  resolveDefaultBrandForCategory,
} from "@/infrastructure/genrank/repository";
import { sanitizeSearchQuery } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const rawBrand = request.nextUrl.searchParams.get("brand") || "";
  const category = request.nextUrl.searchParams.get("category") || undefined;
  const explicitBrand = sanitizeSearchQuery(rawBrand);
  const brand =
    explicitBrand ||
    (category ? resolveDefaultBrandForCategory(category) : null) ||
    "토스";

  if (!brand) {
    return NextResponse.json(
      { error: "분석할 브랜드명, 카테고리 또는 지역명을 입력해 주세요." },
      { status: 400 }
    );
  }

  const data = await getBrandXRay(brand, category);
  if (!data) {
    return NextResponse.json(
      {
        error: `'${brand}'에 대한 GenRank 주간 지수 데이터가 아직 없습니다.`,
        suggestions: getFeaturedBrandsList().slice(0, 4),
      },
      { status: 404 }
    );
  }

  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=120, stale-while-revalidate=600" },
  });
}
