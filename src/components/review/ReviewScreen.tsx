import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { claims, reviewPath, reviewSentence } from "@/domain/review";
import { readReview, latestByQuestion, publicationExamples, type ReviewQuery } from "@/infrastructure/genrank/reviews";
import { ReviewDesk } from "./ReviewDesk";

export function reviewMetadata(slug: string, query: ReviewQuery, home = false): Metadata {
  const selected = readReview(slug, query);
  if (!selected) return { title: "검토 자료를 찾을 수 없습니다", robots: { index: false } };
  const { edition, brand, claim } = selected;
  const result = reviewSentence(edition, brand, claim);
  const title = home ? "AI 인용 문장 교정실" : `${brand.name} ‘${claims[claim]}’ 검토 · ${edition.topic} · ${edition.week}`;
  const description = `${edition.text} ${edition.week} 측정 주, ${brand.name} 언급 ${result.mentions}/${result.n}건, 첫 등장 ${result.firsts}/${result.n}건. ${result.hold ? "미확인 응답으로 판정을 보류합니다." : "원문을 확인하고 교정한 문장을 출처와 함께 복사하세요."}`;
  const selection = { slug, week: edition.week, brand: brand.slug, claim };
  const url = home ? "/" : Object.keys(query).length ? reviewPath(selection) : `/review/${slug}`;
  return {
    title: home ? `CiteRay | ${title}` : title, description, alternates: { canonical: url },
    openGraph: {
      title: `${title} | CiteRay`, description, url, locale: "ko_KR", type: "website",
      images: [{ url: `/api/og/review?${new URLSearchParams(selection)}`, width: 1200, height: 630 }],
    },
  };
}

export function ReviewScreen({ slug, query = {} }: { slug: string; query?: ReviewQuery }) {
  const selected = readReview(slug, query);
  if (!selected) notFound();
  const { edition, claim, brand, choices } = selected;
  const selection = { slug, week: edition.week, brand: brand.slug, claim };
  return <ReviewDesk key={reviewPath(selection) + (query.week ? ":saved" : ":latest")} initial={selection}
    pinned={!!query.week} editions={choices} latest={latestByQuestion} examples={publicationExamples} />;
}
