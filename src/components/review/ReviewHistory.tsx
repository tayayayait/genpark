import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bookmark, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { GenRankSource } from "@/components/ui/GenRankSource";
import {
  claims, compareEditions, reviewPath, reviewTopics, type Brand, type Claim,
  type Edition, type Review, type Selection,
} from "@/domain/review";

export type Latest = Record<string, Edition>;
type Saved = Selection & {
  mentions: number; firsts: number; n: number; hold: boolean; brandId: string; name: string;
};
const key = "citeray.review.shelf.v1";

function readShelf(): Saved[] {
  const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(item => item && reviewTopics.some(t => t.slug === item.slug) &&
    typeof item.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.week) &&
    typeof item.brand === "string" && item.brand.length <= 150 &&
    typeof item.brandId === "string" && typeof item.name === "string" && typeof item.hold === "boolean" &&
    (item.claim === "first" || item.claim === "mention") &&
    [item.mentions, item.firsts, item.n].every(Number.isSafeInteger)).slice(0, 50);
}

export function useShelf() {
  const [saved, setSaved] = useState<Saved[]>([]);
  useEffect(() => {
    function load() {
      try { setSaved(readShelf()); } catch { setSaved([]); }
    }
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  function toggle(selection: Selection, result?: Review, brand?: Brand) {
    try {
      const existing = readShelf();
      const updated = existing.filter(item => reviewPath(item) !== reviewPath(selection));
      const remove = updated.length !== existing.length;
      if (!remove && result && brand) {
        if (updated.length >= 50) return toast.error("저장한 문장 50개 중 하나를 먼저 지워 주세요.");
        const { n, mentions, firsts, hold } = result;
        updated.unshift({ ...selection, n, mentions, firsts, hold, brandId: brand.id, name: brand.name });
      }
      localStorage.setItem(key, JSON.stringify(updated));
      setSaved(updated);
      toast.success(remove ? "보관함에서 삭제했습니다." : "이 브라우저의 보관함에 저장했습니다.", { position: "bottom-center" });
    } catch { toast.error("브라우저 저장 공간을 사용할 수 없습니다."); }
  }
  return { saved, toggle };
}

export function Shelf({ saved, latest, toggle }: ReturnType<typeof useShelf> & { latest: Latest }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="library-button" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
      <Bookmark size={17} /> 보관함 {saved.length > 0 && <b>{saved.length}</b>}
    </button>
    <dialog ref={dialog} className="proof-modal" aria-labelledby="library-title">
      <div className="desk-line">
        <h2 id="library-title">내 보관함</h2>
        <button className="icon-action" aria-label="보관함 닫기" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <p>이 브라우저에 검토 조건과 집계만 저장합니다. 직접 쓴 원고는 남지 않습니다.</p>
      {!saved.length && <div className="empty-shelf">검토한 문장에서 ‘저장’을 누르면 다음 측정 주에 같은 표현을 다시 확인할 수 있습니다.</div>}
      {saved.map(item => {
        const topic = reviewTopics.find(t => t.slug === item.slug);
        const path = reviewPath(item);
        const next = latest[item.slug];
        const brand = next?.brands.find(b => b.id === item.brandId);
        return <div className="library-entry" key={path}>
          <div>
            <Link href={path} onClick={() => dialog.current?.close()}>
              {topic?.topic} · {item.name} · {claims[item.claim]} <ArrowUpRight size={15} />
            </Link>
            <small>{item.week} · {item.hold && "판정 보류 · "}언급 {item.mentions}/{item.n} · 첫 등장 {item.firsts}/{item.n}</small>
            <GenRankSource page="q" slug={item.slug} label="GenRank.com 질문" />
            {next?.week > item.week ? brand ?
              <Link className="revisit" href={reviewPath({ ...item, week: next.week, brand: brand.slug }) + "#weekly"} onClick={() => dialog.current?.close()}>
                새 측정 확인하기 <ArrowRight size={14} />
              </Link> : <small>새 측정에서 같은 브랜드를 확인할 수 없습니다.</small> : <small>새 측정 없음</small>}
          </div>
          <button aria-label={item.name + " 검토 삭제"} className="icon-action" onClick={() => toggle(item)}><Trash2 size={17} /></button>
        </div>;
      })}
    </dialog>
  </>;
}

export function Weekly({ editions, edition, brand, claim, currentOnly }: {
  currentOnly: boolean;
  editions: Edition[]; edition: Edition; brand: Brand; claim: Claim;
}) {
  const previous = editions.find(q => q.week < edition.week);
  const next = editions[0];
  const diff = previous && compareEditions(previous, edition, brand, claim);
  const oldBrand = previous?.brands.find(item => item.id === brand.id);
  const newBrand = next.brands.find(item => item.id === brand.id);
  return <section className="study" id="weekly">
    <h2>측정 주가 바뀌면?</h2>
    {diff && previous && oldBrand ? <>
      <p>{previous.week}과 {edition.week}의 응답을 비교합니다.</p>
      <div className="week-pair">
        {[previous, edition].map((q, i) => {
          const r = i ? diff.after : diff.before;
          if (i && currentOnly) return <div key={q.week} className="week-live">
            {q.week} · v{q.version} · API<b>{r.hold ? "판정 보류" : `${claim === "first" ? "첫 등장" : "언급"} ${claim === "first" ? r.firsts : r.mentions}/${r.n}건`}</b>
          </div>;
          return <Link key={q.week} href={reviewPath({ slug: q.slug, week: q.week, brand: i ? brand.slug : oldBrand.slug, claim })}>
            {q.week} · v{q.version}<b>{r.hold ? "판정 보류" : `${claim === "first" ? "첫 등장" : "언급"} ${claim === "first" ? r.firsts : r.mentions}/${r.n}건`}</b>
          </Link>;
        })}
      </div>
      {diff.changedSetup && <p className="caution">측정 방식 또는 서비스 구성이 달라져 단순 증감으로 해석할 수 없습니다.</p>}
      {(diff.before.hold || diff.after.hold) && <p>양쪽 모두 확인된 응답만 대조합니다.</p>}
      <details>
        <summary>등장 순서나 출처가 달라진 서비스 {diff.changes.length}곳</summary>
        {diff.changes.map(({ row, old, changed, incoming, outgoing }) => <div key={row.id} className="change">
          <b>{row.service}</b>
          {changed && <div>첫 등장 {old.first?.name} → {row.first?.name} · {brand.name} {old.rank ?? "없음"} → {row.rank ?? "없음"}</div>}
          {incoming.length > 0 && <div>추가된 출처 · {incoming.join(", ")}</div>}
          {outgoing.length > 0 && <div>빠진 출처 · {outgoing.join(", ")}</div>}
        </div>)}
      </details>
    </> : <p>같은 브랜드로 대조할 이전 측정 자료가 없습니다.</p>}
    <GenRankSource page="q" slug={edition.slug} label={"출처 GenRank.com · " + edition.topic} />
    {edition.week === next.week ? <small>{currentOnly ? "API로 확인한 측정 주" : "최근 저장본"} {next.week}</small> :
      newBrand ? <Link className="revisit" href={reviewPath({ slug: next.slug, week: next.week, brand: newBrand.slug, claim }) + "#weekly"}>
        {next.week} 자료로 다시 확인 <ArrowRight size={15} />
      </Link> : <small>새 측정에서 같은 브랜드를 확인할 수 없습니다.</small>}
  </section>;
}
