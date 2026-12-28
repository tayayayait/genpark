import Link from "next/link";
import { reviewTopics } from "@/domain/review";

export default function MissingReview() {
  return <div className="mx-auto min-h-screen max-w-2xl px-6 py-24">
    <Link className="font-bold text-[#165c4b]" href="/">CiteRay · AI 인용 문장 교정실</Link>
    <h1 className="my-5 text-3xl font-bold tracking-tight">이 조건으로 검토한 자료가 없습니다</h1>
    <p>질문, 측정 주, 브랜드 또는 검토 표현을 확인해 주세요. 아래에서 저장된 질문을 선택하면 최신 측정 주로 열립니다.</p>
    <ul className="mt-8 divide-y divide-stone-300 border-y border-stone-300">
      {reviewTopics.map(topic => <li key={topic.slug}>
        <Link className="block py-4 font-semibold text-[#165c4b] hover:underline" href={`/review/${topic.slug}`}>
          {topic.topic} · {topic.brand} →
        </Link>
      </li>)}
    </ul>
  </div>;
}
