"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  ArrowDownRight, ArrowRight, Bookmark, CalendarDays, Check, ChevronDown, CircleHelp,
  Copy, FilePenLine, Link2, Menu, PenLine, RefreshCw, Undo2, X,
} from "lucide-react";
import { GenRankSource } from "@/components/ui/GenRankSource";
import { withJosa } from "@/lib/utils";
import {
  claims, defaultPair, manuscript, matchManuscript, reviewPath,
  reviewSentence, reviewTopics, type Claim, type Edition, type ReviewRow, type Selection,
} from "@/domain/review";
import { deskReview } from "@/domain/desk-review";
import type { ReadingChoice } from "@/domain/reading";
import { useReviewSources, type Ready, type SourceState } from "./useReviewSources";
import { Evidence, measuredAt, ProofLinks } from "./ProofEvidence";
import { reasons, SourceCheck, SourceTrail } from "./SourceCheck";
import { PairStudy } from "./PairStudy";
import { ReadingDesk } from "./ReadingDesk";
import { Shelf, useShelf, Weekly, type Latest } from "./ReviewHistory";
import { checkIssues, PublicationDesk, RecordIssue, usePublications } from "./PublicationDesk";
import { priorities, type Publication } from "@/domain/publication";
import "./proof.css";
import "./publication.css";
import "./reading.css";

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

function NavigationProgress() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 1800);
    return () => clearTimeout(timer);
  }, []);
  return <p role="status" className="progress"><RefreshCw size={16} />
    {slow ? "새 측정 자료를 불러오는 데 시간이 걸립니다. 아래에는 이전 결과가 표시됩니다." : "선택한 측정 자료를 불러오는 중입니다…"}
  </p>;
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

export function ReviewDesk({ initial, editions, latest, examples, pinned }: {
  initial: Selection; editions: Edition[]; latest: Latest; examples: Publication[]; pinned: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const book = usePublications();
  const [tracking, setTracking] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const sample = !book.items.length;
  const watching = sample && tracking ? examples : book.items;
  const { results, refresh } = useReviewSources([initial.slug, ...watching.map(p => p.snapshot.question.slug)], latest);
  const feed: SourceState = results[initial.slug] ?? { status: "loading" };
  const ready = feed.status === "ready" ? feed : undefined;
  // Unpinned visits follow validated API data until editing starts. Never swap a user's proof mid-edit.
  type Pick = "archive" | { source: Ready; brandId: string; claim: Claim };
  const [pick, setPick] = useState<Pick | null>(pinned ? "archive" : null);
  const manual = pick && pick !== "archive" ? pick : undefined;
  const source = pick === "archive" ? undefined : manual?.source ?? ready;
  const { edition, brand, claim, result, selection, archive, live, reproducible } =
    deskReview(editions, initial, source?.current, manual);
  const target = ready?.current.brands.find(b => b.id === brand.id);
  const canActivate = ready && target && (!live || source !== ready);
  const activeKey = reviewPath(selection) + (live ? source?.checkedAt : "archive");
  const readingKey = edition.slug + edition.week + edition.version + (live ? source?.checkedAt : "archive");
  const reading = useRef<ReadingChoice>(null);
  const recorder = useRef<{ open: (includeReading: boolean) => void }>(null);
  function changeQuestion(slug: string) {
    const week = !live && pinned ? "week=" + edition.week + "&" : "";
    startTransition(() => router.push(`/review/${slug}?${week}claim=${claim}`, { scroll: false }));
  }
  const effectiveWeeks = live ? [edition, ...editions.filter(q => q.week !== edition.week)] : editions;
  const pair = defaultPair(result);
  const [mobilePane, setMobilePane] = useState<"draft" | "pair" | "evidence">("draft");
  const showEvidence = !pair || mobilePane === "evidence";
  const switcher = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  function changePane(view: typeof mobilePane) {
    setMobilePane(view);
    const sheet = switcher.current?.parentElement;
    if (switcher.current?.offsetHeight && sheet && sheet.getBoundingClientRect().top < 0) {
      sheet.scrollIntoView({ block: "start" });
    }
  }
  const [comparing, setComparing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(manuscript(edition, brand, claim));
  const [unmatched, setUnmatched] = useState(false);
  const [copyPreview, setCopyPreview] = useState({ text: "", manual: false });
  const copyDialog = useRef<HTMLDialogElement>(null);
  const shelf = useShelf();
  const entries = useMemo(() => checkIssues(watching, slug => {
    const feed = results[slug];
    if (feed?.status === "ready") {
      return { edition: feed.current, label: feed.source === "api" ? "GenRank API" : "서버 캐시", pending: false };
    }
    return { edition: latest[slug], label: "저장본 기준", pending: feed?.status !== "error",
      warning: feed?.status === "error" ? reasons[feed.reason][0] : feed?.status === "slow" ? "응답이 늦어지고 있습니다." : "" };
  }), [watching, results, latest]);
  const needsCheck = sample ? [] : entries.filter(e => !e.data.pending && !e.audit.resolved && e.audit.status !== "keep");
  const due = needsCheck.length;
  const urgent = needsCheck[0];
  const unfinished = book.items.find(item => item.reading?.selected.some(url => !item.reading?.checked.includes(url)));
  function showIssues(id: string) {
    setSelectedId(id);
    setTracking(true);
    window.scrollTo({ top: 0 });
  }
  const path = reviewPath(selection);
  const saved = shelf.saved.some(item => reviewPath(item) === path);
  const critical = result.rows.find(r => r.issue) || result.exceptions[0] || result.rows[0];
  const tone = result.hold || editing ? "held" : result.exceptions.length && !applied ? "needs-edit" : "approved";
  function choose(value: Pick) {
    setPick(value);
    setEditing(false); setApplied(false); setUnmatched(false); setOpen(null); setMobilePane("draft");
  }
  function lockProof() {
    if (pick === null) setPick(live && source ? { source, brandId: brand.id, claim } : "archive");
  }
  function navigate(next: Partial<Selection>) {
    if (live && source && !next.week) {
      const chosen = edition.brands.find(b => b.slug === (next.brand ?? brand.slug));
      if (chosen) choose({ source, brandId: chosen.id, claim: next.claim ?? claim });
      return;
    }
    const url = reviewPath({ ...selection, ...next });
    if (url === reviewPath(initial) && (pinned || !next.week)) { choose("archive"); return; }
    startTransition(() => router.push(url, { scroll: false }));
  }
  function inspect(row: ReviewRow) {
    setMobilePane("evidence");
    setOpen(row.id);
    requestAnimationFrame(() => {
      const button = document.getElementById(`service-${row.engine}`);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: window.matchMedia("(max-width:960px)").matches ? "center" : "nearest" });
    });
  }
  function reveal() { if (critical) inspect(critical); }
  function showDraft() {
    setTracking(false);
    setMobilePane("draft");
    requestAnimationFrame(() => {
      const sheet = document.getElementById("sheet");
      sheet?.focus({ preventScroll: true });
      sheet?.scrollIntoView({ block: "start" });
    });
  }
  async function copy(text: string, message?: string) {
    if (!text) return false;
    function preview(manual: boolean) {
      if (!copyDialog.current) return;
      setCopyPreview({ text, manual });
      copyDialog.current.showModal();
    }
    try {
      await navigator.clipboard.writeText(text);
      if (message) toast.success(message, {
        position: "bottom-center",
        action: { label: "복사본 보기", onClick: () => preview(false) },
      });
      return true;
    } catch {
      preview(true);
      return false;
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
          <button aria-pressed={!tracking} onClick={() => { setTracking(false); window.scrollTo({ top: 0 }); }}>인용 출처</button>
          <button onClick={showDraft}>문장 교정실</button>
          <button aria-pressed={tracking} onClick={() => showIssues("")}>발행 후 점검 {due > 0 && <b>{due}</b>}</button>
          <Link href="/xray">브랜드 분석</Link>
          <Link href="/map">동네 지도</Link>
        </nav>
        <div className="mast-actions">
          <button className="mobile-follow" onClick={() => tracking ? setTracking(false) : showIssues("")}>
            {tracking ? "교정실로" : "발행 후 점검"}{!tracking && due > 0 && <b>{due}</b>}
          </button>
          <a href="#review-help" className="help"><CircleHelp size={16} /> 이용 방법</a>
          <Shelf {...shelf} latest={latest} />
          <details className="compact-nav" ref={menu}
            onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
            onKeyDown={e => { if (e.key === "Escape") { e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); } }}>
            <summary aria-label="메뉴"><Menu size={21} /></summary>
            <div onClick={() => { if (menu.current) menu.current.open = false; }}>
              <button onClick={showDraft}>문장 교정실</button>
              <button onClick={() => showIssues("")}>발행 후 점검</button>
              <Link href="/xray">브랜드 분석</Link>
              <Link href="/map">동네 지도</Link>
              <a href="#review-help">이용 방법</a>
            </div>
          </details>
        </div>
      </div>
    </header>

    <div className="press-width">
      {tracking && <>
        <div className="proof-head issue-heading">
          <div><h1>발행 후 <span>점검</span></h1>
          <p>지난 호의 문장과 새 응답을 대조해 정정할 내용과 후속 소식을 구분합니다.</p></div>
        </div>
        <PublicationDesk entries={entries} book={book} selected={selectedId} select={setSelectedId}
          sample={sample} copy={copy} leave={() => setTracking(false)} refresh={refresh} />
      </>}
      <div hidden={tracking}>
      {unfinished?.reading && <button className="issue-alert reading-alert" onClick={() => showIssues(unfinished.id)}>
        <b>이어서 검토</b><span>{unfinished.label} · {unfinished.snapshot.week_start}</span>
        <strong>남은 글 {unfinished.reading.selected.filter(url => !unfinished.reading?.checked.includes(url)).length}편 <ArrowRight size={16} /></strong>
      </button>}
      {urgent && <button className="issue-alert" onClick={() => showIssues(urgent.item.id)}>
        <b>점검할 문장 {due}건</b>
        <span>{urgent.item.label} · {urgent.audit.brand.name}</span>
        <strong>{priorities[urgent.audit.status]} <ArrowRight size={16} /></strong>
      </button>}
      <div className="proof-head">
        <div>
          <h1>AI 인용 문장 <span>교정실<svg viewBox="0 0 144 14" preserveAspectRatio="none" aria-hidden>
            <path d="M3 10Q48 0 141 5M25 12Q69 5 124 8" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.3"/>
          </svg></span></h1>
          <p>뉴스레터 편집자를 위한 출처 검토와 문장 교정</p>
        </div>
        <div className="week-controls">
          <label className="week-picker">
            <CalendarDays size={16} /><span>측정 주</span>
            <select aria-label="측정 주" disabled={pending || editing} value={live ? "live" : edition.week} onChange={event => {
              if (event.target.value === "live" && ready && target) return choose({ source: ready, brandId: target.id, claim });
              const selectedWeek = editions.find(q => q.week === event.target.value);
              if (!selectedWeek?.brands.length) return toast.error("이 주차에 확인 가능한 브랜드가 없습니다.");
              const same = selectedWeek.brands.find(b => b.id === brand.id);
              if (!same) toast.info("같은 브랜드가 없어 해당 주의 기본 브랜드를 표시합니다.");
              navigate({ week: selectedWeek.week, brand: (same || selectedWeek.brands[0]).slug });
            }}>
              {(live || target) && <option value="live">{(live ? edition.week : ready?.current.week)?.replaceAll("-", ". ")} · API</option>}
              {editions.map(q => <option key={q.week} value={q.week}>{q.week.replaceAll("-", ". ")} · 저장본</option>)}
            </select><ChevronDown size={15} />
          </label>
          <button className="paper-button compare-now" aria-haspopup="dialog" disabled={editing || pending}
            onClick={() => setComparing(true)}><RefreshCw size={16} />최신 원문 대조</button>
        </div>
      </div>
      <div className="feed-status" data-state={feed.status}>
        <span role="status">
          {live && source ? <><i />{source.source === "cache" ? "서버 캐시" : "GenRank API"} · {measuredAt(new Date(source.checkedAt).toISOString())} 조회</> :
            <>{pinned || pick === "archive" ? "고정 예시" : "저장본 사용"}</>}
          {" · v" + edition.version}
          {feed.status === "loading" && " · 새 원문 확인 중…"}
          {feed.status === "slow" && " · 조회가 늦어지고 있습니다. 현재 자료로 교정할 수 있습니다."}
          {feed.status === "error" && <> · {reasons[feed.reason][0]} <strong>{reasons[feed.reason][1]}</strong></>}
          {ready && !target && " · 새 응답에서 같은 브랜드가 확인되지 않아 저장본을 유지합니다."}
        </span>
        <a className="source-path" href="#api-source">API 경로 보기</a>
        {canActivate && <button disabled={editing || pending} onClick={() => choose({ source: ready, brandId: target.id, claim })}>
          최신 응답으로 교정 <ArrowRight size={14} />
        </button>}
        {feed.status === "error" && feed.reason !== "offline" && feed.reason !== "quota" &&
          <button disabled={editing || pending} onClick={() => refresh(initial.slug)}>다시 시도</button>}
      </div>
      <div inert={pending || editing}>
        <ReadingDesk key={readingKey} {...{ edition, result, inspect, copy, changeQuestion, reading }} draft={showDraft} lock={lockProof}
          record={() => {
            lockProof();
            setMobilePane("draft");
            requestAnimationFrame(() => recorder.current?.open(true));
          }}/>
      </div>
      <div className="read-bridge">
        <h2>원고와 답변 대조</h2>
        <a href="#reading">인용 출처로 돌아가기 ↑</a>
      </div>
      <section id="sheet" tabIndex={-1} className="proof-sheet" aria-label="문장과 근거 검토" aria-busy={pending}>
        <fieldset className="toolbar" disabled={pending || editing}>
          <legend className="sr-only">검토 조건</legend>
          <Picker label="질문" value={edition.slug} items={reviewTopics.map(q => [q.slug, q.slug === edition.slug ? edition.text : q.topic])}
            select={changeQuestion} />
          <Picker label="브랜드" value={brand.slug} items={edition.brands.map(b => [b.slug, b.name])}
            select={brand => navigate({ brand })} />
          <Picker label="검토 표현" value={claim} items={Object.entries(claims)}
            select={claim => navigate({ claim: claim as Claim })} />
        </fieldset>
        {pending && <NavigationProgress />}
        <div className="mobile-switch" role="group" aria-label="교정 화면" ref={switcher}>
          <button aria-pressed={mobilePane === "draft"} disabled={pending} onClick={() => changePane("draft")}>원고 교정</button>
          {pair && <button aria-pressed={mobilePane === "pair"} disabled={editing || pending} onClick={() => changePane("pair")}>두 답변 실험</button>}
          <button aria-pressed={mobilePane === "evidence"} disabled={editing || pending} onClick={() => changePane("evidence")}>원문 {total}건</button>
        </div>
        <div className="proof-spread" data-pane={pair || mobilePane !== "pair" ? mobilePane : "evidence"} inert={pending} onClickCapture={lockProof} onChangeCapture={lockProof}>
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
                <h3>{!result.hold && !applied && <PenLine size={15} />}{result.hold ? "판정을 보류한 이유" : applied ? "수정 전 문장" : good ? "출처를 덧붙인 문장" : "교정 제안"}</h3>
                {result.hold ? <p>원문과 등장 순서가 확인된 응답만 집계했습니다. 전체를 단정할 수 없어 교정과 복사를 보류합니다. 다른 측정 주나 질문을 선택해 보세요.</p> :
                  applied ? <p className="old-copy">{manuscript(edition, brand, claim)}</p> :
                  <p>{before}<mark>{emphasis}</mark>{after}</p>}
                <ProofLinks edition={edition} brand={brand} />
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
                {reproducible && <><button className="text-action" aria-pressed={saved} onClick={() => shelf.toggle(selection, result, brand)}>
                  <Bookmark size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "저장됨" : "저장"}
                </button>
                <button className="text-action" onClick={() => copy(new URL(path, location.origin).href, "검토 조건과 측정 주를 고정한 링크를 복사했습니다.")}>
                  <Link2 size={17} /> 공유
                </button></>}
                {!reproducible && <small>저장본과 다른 자료입니다. 발행 기록에 근거를 보존하세요.</small>}
                <RecordIssue {...{ edition, result, brand, claim, applied, book, recorder }} show={showIssues}
                  getReading={() => reading.current} />
              </div>
            </>}
          </article>
          <div className="proof-lens" id="check">
            <div className="lens-menu">
              <div role="group" aria-label="대조 방식">
                {pair && <button aria-pressed={!showEvidence} aria-controls="pair-view"
                  onClick={() => changePane("pair")}>두 답변 실험</button>}
                <button aria-pressed={showEvidence} aria-controls="responses"
                  onClick={() => changePane("evidence")}>원문 {total}건</button>
              </div>
            </div>
            {pair && <div id="pair-view" hidden={showEvidence}>
              <PairStudy key={activeKey} edition={edition} initial={pair} result={result} brand={brand} claim={claim} inspect={inspect} copy={copy} />
            </div>}
            <div hidden={!showEvidence}>
              <Evidence edition={edition} brand={brand} claim={claim} result={result} open={open} onOpen={setOpen} />
            </div>
            <button className="return-draft" onClick={() => {
              changePane("draft");
              switcher.current?.querySelector("button")?.focus({ preventScroll: true });
              document.getElementById("sheet")?.scrollIntoView({ block: "start" });
            }}><FilePenLine size={16} />원고로 돌아가기</button>
          </div>
        </div>
      </section>
      <div className="source-line">
        <span>{edition.week} 측정 주 · {total}건 {live ? "API 응답" : "저장본"} · GenRank v{edition.version}</span>
        <div>
          <GenRankSource page="q" slug={edition.slug} label={edition.topic + " 질문"} />
          <GenRankSource page="c" slug={edition.category} label={edition.categoryName + " 분야"} />
        </div>
      </div>
      <div className="studies">
        <SourceTrail {...{ edition, result, claim, brand, inspect }} run={() => setComparing(true)} />
        <Weekly editions={effectiveWeeks} edition={edition} brand={brand} claim={claim} currentOnly={!reproducible} />
      </div>
      <section className="more-reviews">
        <h2>다른 문장도 검토하기</h2>
        {reviewTopics.map(q => <Link key={q.slug} href={`/review/${q.slug}`}>{q.topic} <ArrowRight size={15} /></Link>)}
      </section>
      </div>
      <section id="review-help">
        <h2>교정실 이용 방법</h2>
        <p>첫 화면은 모임통장 질문의 고정 예시입니다. 인용 횟수가 높은 글부터 보여 줍니다. 읽을 수 있는 글 수를 바꿔 여러 답변에 걸친 조합을 찾거나 ‘변경’에서 한 편을 고정하세요. 답변 이름을 누르면 AI 원문을 읽을 수 있습니다. 인용 목록만으로 추천 이유나 사실 여부를 판단할 수는 없습니다.</p>
        <p>‘발행 후 점검’에서 이미 발행한 문장과 새 응답을 비교합니다. 지난 호의 사실이 틀렸다면 정정문을, 새 주차에 수치가 달라졌다면 후속 문구를 복사하세요. 측정 조건이 다르면 직접 비교를 보류합니다.</p>
        <p>‘두 답변 실험’에서 서비스를 두 곳 고르고 나머지 답변을 펼쳐 보세요. 이름을 누르면 해당 원문으로 이동합니다.</p>
        <p>질문과 브랜드를 고른 뒤 ‘모두 언급’과 ‘모두 먼저 언급’을 바꿔 보세요. 밑줄을 누르면 대조한 응답으로 이동합니다. 한 줄씩 펼쳐 원문과 연결된 출처를 확인하세요.</p>
        <p>수정안을 적용하거나 교정 문장을 출처와 함께 복사하세요. 보관함에는 검토 조건과 집계만 저장합니다. ‘발행 기록하기’로 선택한 문장과 근거는 이 브라우저에만 보관합니다. 편집 중인 원고는 서버로 보내지 않습니다.</p>
        <p>GenRank의 해당 주 답변에서 브랜드 ID와 등장 순서를 확인합니다. 서비스별 가중치와 4주 평균은 쓰지 않습니다. GenRank 원문 페이지는 이후 측정에 따라 달라질 수 있습니다.</p>
        <div className="related-links">
          <Link href={`/brand/${encodeURIComponent(brand.slug)}`}>{brand.name} 관련 질문 →</Link>
          <Link href={`/category/${edition.category}`}>같은 분야 질문 →</Link>
          <Link href="/explore">브랜드와 지역 탐색 →</Link>
        </div>
      </section>
      <footer><Wordmark /><GenRankSource label="데이터 출처 GenRank.com API v2" /></footer>
    </div>
    {comparing && <SourceCheck {...{ editions, claim, brand, copy }} state={feed}
      edition={archive.edition} result={reviewSentence(archive.edition, brand, claim)}
      retry={() => refresh(initial.slug)}
      activate={canActivate ? () => choose({ source: ready, brandId: target.id, claim }) : undefined}
      close={() => setComparing(false)} />}
    <dialog className="proof-modal" ref={copyDialog} aria-labelledby="copy-title">
      <div className="desk-line"><h2 id="copy-title">{copyPreview.manual ? "직접 복사하기" : "복사한 내용"}</h2><button className="icon-action" aria-label="닫기" onClick={() => copyDialog.current?.close()}><X /></button></div>
      {copyPreview.manual && <p>자동 복사가 제한되어 있습니다. 아래 내용을 선택해 복사하세요.</p>}
      <textarea aria-label="복사할 내용" rows={7} readOnly onFocus={event => event.target.select()} value={copyPreview.text} />
    </dialog>
  </div>;
}
