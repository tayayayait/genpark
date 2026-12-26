import { NextRequest, NextResponse } from "next/server";
import { searchCatalog } from "@/infrastructure/genrank/repository";
import { hasGenRankApiKey } from "@/infrastructure/genrank/client";
import { sanitizeSearchQuery } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("q") || "";
  const q = sanitizeSearchQuery(raw);
  const localOnly = request.nextUrl.searchParams.get("scope") === "local" && hasGenRankApiKey();
  const result = await searchCatalog(q, localOnly);
  return NextResponse.json(result, {
    headers: {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      ...(localOnly && q.length >= 2 && result.brands.length < 2 && { "X-Search-Expand": "1" }),
    },
  });
}
