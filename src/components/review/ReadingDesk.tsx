import { useImperativeHandle, useRef, useState, type Ref } from "react";
import {
  ArrowDown, ArrowUpRight, Check, ChevronDown, ChevronRight, Copy, Minus, Pin, RotateCcw, Shuffle, X,
} from "lucide-react";
import { GenRankSource } from "@/components/ui/GenRankSource";
import { reviewTopics, type Edition, type Review, type ReviewRow } from "@/domain/review";
import {
  bestSources, initialChoice, readingNote, readingPlan, readingSources, type ReadingChoice, type ReadingSource,
} from "@/domain/reading";
import { ServiceMark } from "./ProofEvidence";

const names: Record<string, string> = {
  "hankyung.com": "한국경제", "greened.kr": "녹색경제신문", "blog.naver.com": "네이버 블로그",
  "kakaobank.com": "카카오뱅크", "blog.dighty.com": "다이티",
};

function toggle(items: string[], value: string) {
  return items.includes(value) ? items.filter(x => x !== value) : [...items, value];
}
function label(item: ReadingSource) {
  return Object.hasOwn(names, item.host) ? names[item.host] : item.host;
}
function urls(items: ReadingSource[]) { return items.map(s => s.url); }

export function ReadingDesk({ edition, result, inspect, copy, draft, lock, changeQuestion, reading, record }: {
  edition: Edition; result: Review; inspect: (row: ReviewRow) => void;
  copy: (text: string, message: string) => void; draft: () => void; lock: () => void;
  changeQuestion: (slug: string) => void; reading: Ref<ReadingChoice>; record: () => void;
}) {
  const { rows } = result;
  const sources = readingSources(rows);
  const [choice, setChoice] = useState(() => initialChoice(sources));
  useImperativeHandle(reading, () => choice, [choice]);
  const [previous, setPrevious] = useState<ReadingChoice | null>(null);
  const [slot, setSlot] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const plan = readingPlan(rows, sources, choice);
  const { size, chosen, remaining, gain, best } = plan;
  const { limit, excluded, selected, pinned, checked } = choice;
  const reviewed = selected.filter(url => checked.includes(url)).length;
  const prev = previous && readingPlan(rows, sources, previous);
  const added = rows.filter((_, i) => prev && (plan.mask & ~prev.mask) & (1 << i));
  const same = chosen.length > 1 && chosen.every(s => s.mask === chosen[0].mask);
  const missing = remaining.map(r => r.service).join(", ");
  function save(next: ReadingChoice) {
    lock();
    setPrevious(choice);
    setChoice(next);
  }
  function optimize(changes: Partial<ReadingChoice>) {
    const next = { ...choice, ...changes };
    next.pinned = next.pinned.filter(u => !next.excluded.includes(u)).slice(0, next.limit);
    save({ ...next, selected: urls(bestSources(sources, next)) });
  }
  function replace(url: string) {
    const next = [...selected];
    next[slot] = url;
    save({ ...choice, selected: next, pinned: [...pinned.filter(u => u !== selected[slot]), url] });
    dialog.current?.close();
  }
  function pick(index: number) {
    lock();
    setSlot(index);
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  const more = sources.some(s => !selected.includes(s.url) && !excluded.includes(s.url));
  const rowsFor = (s: ReadingSource) => rows.filter((_, i) => s.mask & (1 << i));
  return <section id="reading" className="reading" aria-labelledby="reading-title">
    <div className="read-picks">
      <div className="read-caption">
        <span><label className="read-topic">
          <select aria-label="인용 출처 질문" value={edition.slug} onChange={event => changeQuestion(event.target.value)}>
            {reviewTopics.map(q => <option key={q.slug} value={q.slug}>{q.topic}</option>)}
          </select><ChevronDown size={14}/></label> <i/> <span><span className="read-prefix">인용 글 </span>{sources.length}편</span></span>
        <div className="read-budget" role="group" aria-label="읽을 글 수">
          {[1, 2, 3].map(n => <button key={n} aria-pressed={limit === n}
            onClick={() => optimize({ limit: n })} disabled={n > sources.length || n < pinned.length}>{n}편</button>)}
        </div>
      </div>
      <h2 id="reading-title">마감 전, <em>{["", "한", "두", "세"][limit]} 편</em>만 읽는다면?</h2>
      <p className="read-intro">{!previous && !pinned.length && !excluded.length && chosen.length && selected.every((url, i) => sources[i]?.url === url) ?
        "가장 많이 인용된 글부터 골랐어요. 어떤 AI가 인용했을까요?" :
        "출처 이름을 눌러 글을 읽고, AI 답변과 대조하세요."}</p>
      <div className="read-slots">
        {chosen.map((s, i) => <div key={s.url} className="read-slot">
          <span className="read-number">0{i + 1}</span>
          <div className="read-link">
            <a href={s.url} target="_blank" rel="noopener noreferrer" title={s.url}>{label(s)} <ArrowUpRight size={15}/></a>
            <span title={s.title}>{s.title === s.host ? s.url : s.title}</span>
          </div>
          <button className="read-picker" onClick={() => pick(i)} aria-label={label(s) + " 바꾸기"} aria-haspopup="dialog">
            {pinned.includes(s.url) ? <Pin size={15} /> : "변경"}<ChevronDown size={15}/>
          </button>
        </div>)}
        {chosen.length < limit && more && <button className="read-extra" onClick={() => pick(chosen.length)}>+ 직접 한 편 더 고르기</button>}
        {!chosen.length && <p role="status">{sources.length ? "모든 글을 제외했습니다. 제외를 해제해 보세요." : "인용 링크가 없습니다. 목록에서 AI 답변을 직접 읽어 보세요."}</p>}
      </div>
      <div className="read-outcome" aria-live="polite" aria-atomic="true">
        <strong className={gain ? "needs-swap" : ""}>{prev && size !== prev.size && <del>{prev.size}</del>} {size}<small> / {rows.length}곳</small></strong>
        <p>{same ? "선택한 글을 인용한 AI가 모두 같아요." :
          added.length ? added.map(r => r.service).join(" · ") + " 추가" :
          !size ? "선택한 글이 없습니다." : "선택한 글을 하나 이상 인용한 AI입니다."}
          {size > 0 && remaining.length === 1 && <b>남은 답변은 {missing}입니다.</b>}
          {size > 0 && !remaining.length && <b>모든 답변이 한 편 이상 인용했습니다.</b>}
        </p>
      </div>
      <div className="read-actions">
        {gain > 0 ? <button className="ink-button" onClick={() => save({ ...choice, selected: urls(best) })}>
          <Shuffle size={17}/> {chosen.length === best.length ? "글 바꿔" : "추천 조합으로"} {gain}곳 더 보기</button> :
          plan.extra && limit < 3 ? <button className="ink-button" onClick={() => optimize({ limit: limit + 1 })}>
            한 편 더 추천받기 <ChevronRight size={17}/></button> :
          <button className="ink-button" onClick={draft}>교정문 보기 <ArrowDown size={17}/></button>}
        {previous ? <button className="read-undo" onClick={() => { setChoice(previous); setPrevious(null); }}><RotateCcw size={14}/> 되돌리기</button>
          : <button className="read-undo" onClick={draft}>원고 교정 <ArrowDown size={15}/></button>}
      </div>
      {gain > 0 && <p className="read-preview">추천 조합에 {plan.added.map(r => r.service).join(" · ")} 추가{plan.lost.length > 0 && " / " + plan.lost.map(r => r.service).join(" · ") + " 제외"}</p>}
      {(!!pinned.length || !!excluded.length) && <div className="read-filters">
        {!!pinned.length && <button onClick={() => save({ ...choice, pinned: [] })}>고정 {pinned.length}편 해제</button>}
        {!!excluded.length && <button onClick={() => optimize({ excluded: [] })}>제외 {excluded.length}편 복원</button>}
      </div>}
    </div>
    <div className="read-ledger">
      <div className="read-caption"><h3>누가 이 글을 인용했나요?</h3>
        <GenRankSource page="q" slug={edition.slug} label="GenRank 질문" /></div>
      <div className="read-table" style={{ gridTemplateColumns: "minmax(0, 1fr) " + "minmax(32px, 14%) ".repeat(chosen.length) + "24px" }}>
        <span>AI 답변 원문</span>{chosen.map((s,i) => <span key={s.url} title={label(s)}>0{i + 1}</span>)}<span/>
        {rows.map((r,i) => <button key={r.id} onClick={() => inspect(r)} className={added.includes(r) ? "read-new" : ""}
          aria-label={r.service + " 답변 열기 · " + (chosen.filter(s => s.mask & (1 << i)).map(label).join(", ") || "선택한 글 인용 없음")}>
          <b><ServiceMark row={r}/>{r.service}{added.includes(r) && <small>추가</small>}</b>
          {chosen.map(s => <span key={s.url}>{s.mask & (1 << i)
            ? <Check className="read-match" strokeWidth={3} size={20}/> : <Minus size={16}/>}</span>)}
          <ChevronRight size={15}/>
        </button>)}
      </div>
      <p className="read-key"><Check size={14}/> 인용 목록에 있는 글입니다. 사실 여부는 직접 확인하세요.</p>
      {remaining.length > 0 && <p className="read-remain">남은 답변 {remaining.length}곳 <span>{missing}</span></p>}
      {plan.extra && <a className="read-next" href={plan.extra.url} target="_blank" rel="noopener noreferrer">
        다음에 읽을 글 · {label(plan.extra)} <ArrowUpRight size={14}/></a>}
    </div>
    {!!chosen.length && <div className="read-check">
      <strong>직접 검토 {reviewed}/{chosen.length}편</strong>
      {chosen.map((s,i) => <label key={s.url} title={s.title}>
        <input type="checkbox" checked={checked.includes(s.url)}
          onChange={() => save({ ...choice, checked: toggle(checked, s.url) })} />
        <span>0{i+1} {label(s)}</span>
      </label>)}
      <div className="read-exports">
        <button className="paper-button" onClick={() => copy(readingNote(edition, plan, checked), "검토 메모와 출처를 복사했습니다.")}><Copy size={15}/> 검토 메모 복사</button>
        {!result.hold && <button className="read-store" aria-haspopup="dialog" onClick={record}>발행 기록에 저장 <ChevronRight size={15}/></button>}
      </div>
    </div>}
    <dialog ref={dialog} className="proof-modal read-dialog" aria-labelledby="pick-title">
      <div className="desk-line"><h2 id="pick-title">{slot + 1}번째 글 고르기</h2>
        <button className="icon-action" aria-label="닫기" onClick={() => dialog.current?.close()}><X size={20}/></button></div>
      <p>직접 고른 글은 고정됩니다. 고정을 풀면 다른 글로 추천받을 수 있습니다.</p>
      {selected[slot] && <div className="read-filters">
        <button onClick={() => { save({ ...choice, pinned: toggle(pinned, selected[slot]) }); dialog.current?.close(); }}>
          <Pin size={14}/>{pinned.includes(selected[slot]) ? "고정 해제" : "이 글 고정"}</button>
        <button onClick={() => { optimize({ excluded: [...excluded, selected[slot]] }); dialog.current?.close(); }}>이 글 제외하고 추천</button>
      </div>}
      {sources.filter(s => !excluded.includes(s.url)).map(s => <div className="read-option" key={s.url}>
        <button onClick={() => replace(s.url)} disabled={selected.includes(s.url)}>
          <b>{label(s)} {selected.includes(s.url) && "· 선택됨"}</b>
          <span>{s.title === s.host ? s.url : s.title}</span>
          <small>{rowsFor(s).map(r => r.service).join(" · ")}</small>
        </button>
        <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={label(s) + " 글 열기"} title={s.url}><ArrowUpRight size={18}/></a>
      </div>)}
    </dialog>
  </section>;
}
