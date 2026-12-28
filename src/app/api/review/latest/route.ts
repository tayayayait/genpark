import { NextResponse } from "next/server";
import { reviewTopics } from "@/domain/review";
import { parseReviewSource, type SourceResult } from "@/domain/review-source";
import { requestGenRank, hasGenRankApiKey } from "@/infrastructure/genrank/client";
import { latestByQuestion } from "@/infrastructure/genrank/reviews";

export const dynamic = "force-dynamic";
const freshness = 30 * 60_000;
// One bounded entry per supported question. Never reuse the six-day brand analysis cache.
const cache = new Map<string, Extract<SourceResult, { ok: true }>>();

function respond(result: SourceResult, status = 200) {
  return NextResponse.json(result, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug");
  if (!slug || params.size !== 1 || !reviewTopics.some(q => q.slug === slug)) {
    return respond({ ok: false, reason: "invalid" }, 400);
  }
  if (!hasGenRankApiKey()) return respond({ ok: false, reason: "offline" }, 503);
  const cached = cache.get(slug);
  if (cached && Date.now() - cached.checkedAt < freshness) {
    return respond({ ...cached, source: "cache" });
  }
  const response = await requestGenRank(`/questions/${encodeURIComponent(slug)}/results?language=ko`);
  if (!response.ok) {
    return respond(response, response.reason === "quota" ? 429 : response.reason === "timeout" ? 504 : 502);
  }
  const parsed = parseReviewSource(response.data, slug);
  if (!parsed.ok) return respond(parsed, 502);
  if (parsed.data.week_start < latestByQuestion[slug].week) {
    return respond({ ok: false, reason: "stale" }, 502);
  }
  const result = { ...parsed, checkedAt: Date.now(), source: "api" } as const;
  cache.set(slug, result);
  return respond(result);
}
