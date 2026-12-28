"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  ArrowDownRight, ArrowRight, Bookmark, CalendarDays, Check, ChevronDown, CircleHelp,
  Copy, FilePenLine, Link2, PenLine, Undo2, X,
} from "lucide-react";
import { GenRankSource } from "@/components/ui/GenRankSource";
import { withJosa } from "@/lib/utils";
import {
  claims, manuscript, matchManuscript, resolveSelection, reviewPath,
  reviewSentence, reviewTopics, type Claim, type Edition, type Selection,
} from "@/domain/review";
import { Evidence, PairStudy } from "./ProofEvidence";
import { Shelf, useShelf, Weekly, type Latest } from "./ReviewHistory";
import "./proof.css";

function Picker({ label, value, items, select }: {
  label: string; value: string; items: [string, string][]; select: (value: string) => void;
}) {
  return <label className="proof-picker">
    <span>{label === "검토 표현" ? "표현" : label}</span>
    <select title={items.find(([key]) => key === value)?.[1]} aria-label={label} value={value} onChange={e => select(e.target.value)}>
      {items.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden />
  </label>;
}

function Wordmark() {
  return <Link className="wordmark" href="/" aria-label="CiteRay 홈">
    <svg viewBox="0 0 40 36" width="38" height="35" fill="currentColor" aria-hidden>
      <path d="M3 24V13C3 6 9 2 17 2v4c-5 1-7 3-7 6h7v12zM22 24V13c0-7 6-11 14-11v4c-5 1-7 3-7 6h7v12z"/>
      <path d="M1 31Q15 26 39 29L38 31Q18 30 3 34Z"/>
    </svg>
    CiteRay
  </Link>;
}

export function ReviewDesk({ initial, editions, latest }: {
  initial: Selection; editions: Edition[]; latest: Latest;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { edition, brand, claim } = resolveSelection(editions, initial.slug, initial)!;
  const result = reviewSentence(edition, brand, claim);
  const [open, setOpen] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(manuscript(edition, brand, claim));
  const [unmatched, setUnmatched] = useState(false);
  const [copyPreview, setCopyPreview] = useState({ text: "", manual: false });
  const copyDialog = useRef<HTMLDialogElement>(null);
  const shelf = useShelf();
  const path = reviewPath(initial);
  const saved = shelf.saved.some(item => reviewPath(item) === path);
  const critical = result.rows.find(r => r.issue) || result.exceptions[0] || result.rows[0];
  const tone = result.hold || editing ? "held" : result.exceptions.length && !applied ? "needs-edit" : "approved";
  function navigate(next: Partial<Selection>) {
    const url = reviewPath({ ...initial, ...next });
    if (url === path) { setEditing(false); setApplied(false); setUnmatched(false); return; }
    startTransition(() => router.push(url, { scroll: false }));
  }
  function reveal() {
    if (!critical) return;
    setOpen(critical.id);
    const button = document.getElementById(`service-${critical.engine}`);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: window.matchMedia("(max-width:960px)").matches ? "center" : "nearest" });
  }
  async function copy(text: string, message: string) {
    if (!text) return;
    function preview(manual: boolean) {
      if (!copyDialog.current) return;
      setCopyPreview({ text, manual });
      copyDialog.current.showModal();
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message, {
        action: { label: "복사본 보기", onClick: () => preview(false) },
      });
    } catch {
      preview(true);
    }
  }
  function checkDraft() {
    const found = matchManuscript(edition, draft);
    if (!found) return setUnmatched(true);
    navigate({ brand: found.brand.slug, claim: found.claim });
  }
  const total = result.total;
  const checked = claim === "first" ? result.firsts : result.mentions;
  const good = !result.hold && checked === total;
  const emphasis = claim === "mention" ? (result.mentions === total ? "모두에" : `${result.mentions}건에`) :
    result.firsts === total ? "모두에서" : result.firsts ? `${result.firsts}건에서` : "첫 번째로 등장한 응답은 없었다";
  const [before, after] = result.suggestion.split(emphasis);
  return <div className="proof">
    <header className="proof-mast">
      <div className="press-width mast-row">
        <Wordmark />
        <nav aria-label="주 메뉴">
          <Link href="/" aria-current="page">문장 교정실</Link>
          <Link href="/xray">브랜드 분석</Link>
          <Link href="/map">동네 지도</Link>
        </nav>
        <div className="mast-actions">
          <a href="#review-help" className="help"><CircleHelp size={16} /> 이용 방법</a>
          <Shelf {...shelf} latest={latest} />
        </div>
      </div>
    </header>

    <div className="press-width">
      <div className="proof-head">
        <div>
          <h1>AI 인용 문장 <span>교정실<svg viewBox="0 0 144 14" preserveAspectRatio="none" aria-hidden>
            <path d="M3 10Q48 0 141 5M25 12Q69 5 124 8" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.3"/>
          </svg></span></h1>
          <p>뉴스레터 발행 전, 원고 한 줄을 실제 AI 답변과 대조하세요.</p>
        </div>
        <label className="week-picker">
          <CalendarDays size={16} /><span>측정 주</span>
          <select aria-label="측정 주" disabled={pending || editing} value={edition.week} onChange={event => {
            const target = editions.find(q => q.week === event.target.value);
            if (!target?.brands.length) return toast.error("이 주차에 확인 가능한 브랜드가 없습니다.");
            const same = target.brands.find(b => b.id === brand.id);
            if (!same) toast.info("같은 브랜드가 없어 해당 주의 기본 브랜드를 표시합니다.");
            navigate({ week: target.week, brand: (same || target.brands[0]).slug });
          }}>
            {editions.map(q => <option key={q.week} value={q.week}>{q.week.replaceAll("-", ". ")}</option>)}
          </select><ChevronDown size={15} />
        </label>
      </div>
      <section className="proof-sheet" aria-label="문장과 근거 검토" aria-busy={pending}>
        <fieldset className="toolbar" disabled={pending || editing}>
          <legend className="sr-only">검토 조건</legend>
          <Picker label="질문" value={edition.slug} items={reviewTopics.map(q => [q.slug, q.slug === edition.slug ? edition.text : q.topic])}
            select={slug => startTransition(() => router.push(`/review/${slug}?week=${edition.week}&claim=${claim}`, { scroll: false }))} />
          <Picker label="브랜드" value={brand.slug} items={edition.brands.map(b => [b.slug, b.name])}
            select={brand => navigate({ brand })} />
          <Picker label="검토 표현" value={claim} items={Object.entries(claims)}
            select={claim => navigate({ claim: claim as Claim })} />
        </fieldset>
        {pending && <p role="status" className="progress">측정 원문을 대조하는 중입니다…</p>}
        <div className="proof-spread" inert={pending}>
          <article className={`manuscript ${tone}`}>
            <div className="desk-line">
              <h2><FilePenLine size={19} />{applied ? "수정한 원고" : "검토할 문장"}</h2>
              <span className="status" role="status">{editing ? unmatched ? "판정 보류" : "편집 중" : applied ? "적용 완료" : result.verdict}</span>
            </div>
            {editing ? <div className="edit-zone">
              <textarea aria-label="원고 문장" value={draft} autoFocus rows={3} maxLength={300}
                onChange={event => { setDraft(event.target.value); setUnmatched(false); }} />
              <p>현재 질문에서 브랜드나 ‘먼저’를 바꿔 보세요. 위의 두 가지 표현만 검토합니다. 문장은 이 기기를 벗어나지 않습니다.</p>
              {unmatched && <p role="alert">이 문장은 확인할 수 없습니다. 아래 형식으로 맞춰 주세요.</p>}
              <button className="restore" onClick={() => {setDraft(manuscript(edition, brand, claim)); setUnmatched(false);}}>
                {manuscript(edition, brand, claim)} ↺
              </button>
              <div className="proof-actions">
                <button className="ink-button" onClick={checkDraft}>{total}개 응답으로 확인</button>
                <button className="paper-button" onClick={() => setEditing(false)}>취소</button>
              </div>
            </div> : <>
              {applied ? <p className="original applied-text">{before}<mark>{emphasis}</mark>{after}</p> :
                <p className="original">
                  {withJosa(edition.topic, "을/를")} 물었더니 AI {total === 6 ? "여섯" : total} 곳{" "}
                  <button onClick={reveal} title="‘모두’의 근거 보기">모두</button>{" "}
                  {withJosa(brand.name, "을/를")} {claim === "first" && <><button onClick={reveal} title="‘먼저’의 근거 보기">먼저</button>{" "}</>}언급했다.
                </p>}
              <div className="annotation">
                <button onClick={reveal} className="proof-comment">
                  {good || applied ? <Check size={16} /> : <ArrowDownRight size={17} />}
                  {result.hold ? `${result.n}/${total}건 확인 · ${edition.issue || critical?.issue}` :
                    applied ? "측정 주와 확인한 건수를 반영했습니다." :
                    good ? `${total}건 모두 일치해 ‘모두’를 쓸 수 있습니다.` :
                    `${total}건 중 ${checked}건만 ${claim === "first" ? "첫 등장" : "언급"} · 반례 ${result.exceptions.length}건 보기`}
                </button>
                <button className="edit-button" onClick={() => {
                  setEditing(true); setUnmatched(false); setDraft(manuscript(edition, brand, claim));
                }}><PenLine size={14} /> {applied ? "원문 편집" : "문장 편집"}</button>
              </div>
              <div className="correction">
                <h3>{result.hold ? "판정을 보류한 이유" : applied ? "수정 전 문장" : good ? "출처를 덧붙인 문장" : "교정 제안"}</h3>
                {result.hold ? <p>원문과 등장 순서가 확인된 응답만 집계했습니다. 전체를 단정할 수 없어 교정과 복사를 보류합니다. 다른 측정 주나 질문을 선택해 보세요.</p> :
                  applied ? <p className="old-copy">{manuscript(edition, brand, claim)}</p> :
                  <p>{before}<mark>{emphasis}</mark>{after}</p>}
              </div>
              <div className="proof-actions">
                {!result.hold && <>
                  <button className={applied ? "paper-button" : "ink-button"} onClick={() => setApplied(!applied)}>
                    {applied ? <><Undo2 size={16} /> 되돌리기</> : <><Check size={17} /> {good ? "문장 적용" : "수정안 적용"}</>}
                  </button>
                  <button className={applied ? "ink-button" : "paper-button"} onClick={() => copy(result.sourceCopy, "교정 문장과 출처를 복사했습니다.")}>
                    <Copy size={16} /> 출처 포함 복사
                  </button>
                </>}
                <button className="text-action" aria-pressed={saved} onClick={() => shelf.toggle(initial, result, brand)}>
                  <Bookmark size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "저장됨" : "저장"}
                </button>
                <button className="text-action" onClick={() => copy(new URL(path, location.origin).href, "검토 조건과 측정 주를 고정한 링크를 복사했습니다.")}>
                  <Link2 size={17} /> 공유
                </button>
              </div>
            </>}
          </article>
          <Evidence edition={edition} brand={brand} claim={claim} result={result} open={open} onOpen={setOpen} />
        </div>
      </section>
      <div className="source-line">
        <span>{edition.week} 측정 주 · {total}건 저장본 · GenRank v{edition.version}</span>
        <div>
          <GenRankSource page="q" slug={edition.slug} label="질문 원문" />
          <GenRankSource page="e" slug={brand.slug} label={brand.name} />
          <GenRankSource page="c" slug={edition.category} label="분야 원문" />
        </div>
      </div>
      <div className="studies">
        <PairStudy result={result} brand={brand} />
        <Weekly editions={editions} edition={edition} brand={brand} claim={claim} />
      </div>
      <section className="more-reviews">
        <h2>다른 문장도 검토하기</h2>
        {reviewTopics.map(q => <Link key={q.slug} href={`/review/${q.slug}`}>{q.topic} <ArrowRight size={15} /></Link>)}
      </section>
      <section id="review-help">
        <h2>교정실 이용 방법</h2>
        <p>질문과 브랜드를 고른 뒤 ‘모두 언급’과 ‘모두 먼저 언급’을 바꿔 보세요. 밑줄을 누르면 대조한 응답으로 이동합니다. 한 줄씩 펼쳐 원문과 연결된 출처를 확인하세요.</p>
        <p>수정안을 적용하거나 교정 문장을 출처와 함께 복사하세요. 보관함에는 검토 조건과 집계가, 공유 링크에는 검토 조건만 남습니다. 직접 쓴 원고는 저장하지 않습니다.</p>
        <p>GenRank의 해당 주 답변에서 브랜드 ID와 등장 순서를 확인합니다. 서비스별 가중치와 4주 평균은 쓰지 않습니다. GenRank 원문 페이지는 이후 측정에 따라 달라질 수 있습니다.</p>
        <div className="related-links">
          <Link href={`/brand/${encodeURIComponent(brand.slug)}`}>{brand.name} 관련 질문 →</Link>
          <Link href={`/category/${edition.category}`}>같은 분야 질문 →</Link>
          <Link href="/explore">브랜드와 지역 탐색 →</Link>
        </div>
      </section>
      <footer><Wordmark /><GenRankSource label="데이터 출처 GenRank.com API v2" /></footer>
    </div>
    <dialog className="proof-modal" ref={copyDialog} aria-labelledby="copy-title">
      <div className="desk-line"><h2 id="copy-title">{copyPreview.manual ? "직접 복사하기" : "복사한 내용"}</h2><button className="icon-action" aria-label="닫기" onClick={() => copyDialog.current?.close()}><X /></button></div>
      {copyPreview.manual && <p>자동 복사가 제한되어 있습니다. 아래 내용을 선택해 복사하세요.</p>}
      <textarea aria-label="복사할 내용" rows={7} readOnly onFocus={event => event.target.select()} value={copyPreview.text} />
    </dialog>
  </div>;
}
