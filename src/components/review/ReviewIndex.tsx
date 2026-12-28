import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GenRankSource } from "@/components/ui/GenRankSource";
import { reviewPath, reviewSentence } from "@/domain/review";
import { editions } from "@/infrastructure/genrank/reviews";

type Group = "brand" | "category";

export function indexEntries(group: Group, slug: string) {
  return editions.flatMap(q => {
    const brand = group === "brand" ? q.brands.find(b => b.slug === slug) : q.brands[0];
    if (!brand || (group === "category" && q.category !== slug)) return [];
    const selection = { slug: q.slug, brand: brand.slug, week: q.week, claim: "first" as const };
    return [{ q, brand, selection, result: reviewSentence(q, brand, "first") }];
  }).sort((a, b) => b.q.week.localeCompare(a.q.week));
}

export function indexMetadata(group: Group, slug: string): Metadata {
  const rows = indexEntries(group, slug);
  if (!rows.length) return { title: "자료 없음", robots: { index: false } };
  const { q, brand, selection } = rows[0];
  const title = group === "brand" ? `${brand.name} 언급 원문과 주간 기록` : `${q.categoryName} 분야 AI 질문과 응답`;
  const description = `${q.text} 외 주차별 검토 자료 총 ${rows.length}건. AI 서비스별 첫 등장과 언급을 구분해 확인하세요.`;
  const url = `/${group}/${encodeURIComponent(slug)}`;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, images: [{ url: `/api/og/review?${new URLSearchParams(selection)}`, width: 1200, height: 630 }] },
  };
}

export function ReviewIndex({ group, slug }: { group: Group; slug: string }) {
  const rows = indexEntries(group, slug);
  if (!rows.length) notFound();
  const { q, brand } = rows[0];
  return <div className="mx-auto max-w-3xl px-5 py-12">
    <Link href="/" className="text-sm font-bold text-[#165c4b]">← AI 인용 문장 교정실</Link>
    <h1 className="mt-6 mb-2 text-3xl font-bold tracking-tight">{group === "brand" ? brand.name : q.categoryName + " 분야"} 검토 기록</h1>
    <GenRankSource page={group === "brand" ? "e" : "c"} slug={slug} />
    <p className="my-5 text-sm text-stone-600">질문과 주차를 고르면 해당 측정 당시의 원문과 교정 제안을 볼 수 있습니다.</p>
    {rows.map(({ q, selection, result, brand }) =>
      <article key={reviewPath(selection)} className="border-t border-stone-300 py-5">
        <p className="text-sm text-stone-600">{q.week} 측정 주 · {brand.name} · {result.verdict}</p>
        <h2 className="my-2 text-xl font-bold"><Link className="hover:underline" href={reviewPath(selection)}>{q.text} →</Link></h2>
        <p className="mb-3">언급 {result.mentions}/{result.n}건 · 첫 등장 {result.firsts}/{result.n}건 · 전체 {result.total}건</p>
        <GenRankSource page="q" slug={q.slug} label="GenRank 질문 원문" />
      </article>
    )}
  </div>;
}
