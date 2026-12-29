import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ArrowRight, Check, Copy, FileClock, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import {
  auditPublication, priorities, publicationLimit, publicationProof, readPublications,
  type Audit, type Publication, type Wording,
} from "@/domain/publication";
import { manuscript, type Brand, type Claim, type Edition, type Review } from "@/domain/review";
import { GenRankSource } from "@/components/ui/GenRankSource";
import { Highlight, measuredAt, ServiceMark } from "./ProofEvidence";
import { readingNote, readingPlan, readingSources, type ReadingChoice } from "@/domain/reading";

const key = "citeray.review.publications.v1";
function loadIssues() {
  return readPublications(JSON.parse(localStorage.getItem(key) ?? "[]"));
}

export function usePublications() {
  const [items, setItems] = useState<Publication[]>([]);
  const [storageError, setError] = useState(false);
  useEffect(() => {
    function restore() {
      try { setItems(loadIssues()); setError(false); } catch { setError(true); }
    }
    restore();
    window.addEventListener("storage", restore);
    return () => window.removeEventListener("storage", restore);
  }, []);
  function commit(change: (issues: Publication[]) => Publication[]) {
    try {
      const next = change(loadIssues());
      if (next.length > publicationLimit) {
        toast.error("발행 기록이 가득 찼습니다. 이전 기록을 정리해 주세요.");
        return false;
      }
      if (readPublications(next).length !== next.length) throw new Error("Invalid publication");
      localStorage.setItem(key, JSON.stringify(next));
      setItems(next);
      setError(false);
      return true;
    } catch {
      setError(true);
      toast.error("발행 기록을 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.");
      return false;
    }
  }
  return { items, storageError, commit };
}

type Context = { edition: Edition; brand: Brand; claim: Claim; result: Review };
type Book = ReturnType<typeof usePublications>;
type Copy = (text: string, message?: string) => Promise<boolean>;

export function RecordIssue({ edition, brand, result, claim, applied, book, show, getReading, recorder }: Context & {
  applied: boolean; book: Book; show: (id: string) => void;
  getReading: () => ReadingChoice | null; recorder: Ref<{ open: (includeReading: boolean) => void }>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wording, setWording] = useState<Wording>("dated");
  const [label, setLabel] = useState("");
  const [error, setError] = useState(false);
  const [reading, setReading] = useState<ReadingChoice | null>(null);
  const [include, setInclude] = useState(false);
  function open(includeReading: boolean) {
    const current = getReading();
    setReading(current);
    setInclude(includeReading || !!current?.checked.length);
    setWording(applied || result.exceptions.length ? "dated" : "original");
    setError(false);
    dialog.current?.showModal();
  }
  useImperativeHandle(recorder, () => ({ open }));
  if (result.hold) return null;
  function save() {
    const proof = publicationProof(edition, brand, claim, wording);
    if (!proof) return;
    const record = { ...proof, id: crypto.randomUUID(), label: label.trim() || edition.topic, created: Date.now(),
      ...(include && reading?.selected.length ? { reading } : {}) };
    if (!book.commit(entries => [record, ...entries])) return setError(true);
    dialog.current?.close();
    setLabel("");
    show(record.id);
  }
  return <>
    <button className="track-button" aria-haspopup="dialog" onClick={() => open(false)}><FileClock size={17} />발행 기록하기<ArrowRight size={15} /></button>
    <dialog ref={dialog} aria-labelledby="record-title" className="proof-modal record-modal">
      <div className="desk-line">
        <h2 id="record-title">어떤 문장을 발행했나요?</h2>
        <button className="icon-action" aria-label="기록 창 닫기" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <p>다음에 열면 새 응답과 대조합니다. 외부로 발행하거나 전송하지 않습니다.</p>
      <label className="issue-name">발행물 이름 또는 호수 <small>선택</small>
        <input placeholder="예) 주간 경제 12호" maxLength={60} value={label} onChange={e => setLabel(e.target.value)} />
      </label>
      <fieldset>
        <legend className="sr-only">발행 문장 선택</legend>
        {(["dated", "original"] as const).map(mode => <label className="issue-choice" key={mode}>
          <input type="radio" name="wording" checked={wording === mode} onChange={() => setWording(mode)} />
          <span><b>{mode === "dated" ? "측정 주를 밝힌 교정문" : "‘모두’를 쓴 원래 문장"}</b>
            {mode === "dated" ? result.suggestion : manuscript(edition, brand, claim)}</span>
        </label>)}
      </fieldset>
      {!!reading?.selected.length && <label className="save-reading">
        <input type="checkbox" checked={include} onChange={event => setInclude(event.target.checked)}/>
        고른 글 {reading.selected.length}편과 직접 검토 여부도 저장
      </label>}
      <small>이 브라우저에만 이름, 선택한 문장, {edition.week} 측정 주의 근거 {result.n}건을 저장합니다.</small>
      {error && <p role="alert">{book.items.length >= publicationLimit ? "이전 발행 기록을 먼저 정리하세요." : "브라우저 저장 공간을 확인하세요."}</p>}
      <button className="ink-button" onClick={save}>저장하고 바로 점검</button>
    </dialog>
  </>;
}

export type CheckSource = { edition?: Edition; label: string; pending: boolean; warning?: string };
export function checkIssues(items: Publication[], source: (slug: string) => CheckSource) {
  return items.map(item => {
    const data = source(item.snapshot.question.slug);
    const audit = auditPublication(item, data.edition);
    return { item, audit, data };
  }).sort((a, b) => Number(a.audit.resolved) - Number(b.audit.resolved) ||
    Object.keys(priorities).indexOf(a.audit.status) - Object.keys(priorities).indexOf(b.audit.status));
}
type Entry = ReturnType<typeof checkIssues>[number];

function RecordedReading({ item, audit, book, copy }: { item: Publication; audit: Audit; book: Book; copy: Copy }) {
  const reading = item.reading;
  if (!reading) return null;
  const { before, after, then, next } = audit;
  const pool = readingSources(before.rows);
  const plan = readingPlan(before.rows, pool, reading);
  const current = new Set(after?.rows.flatMap(row => row.links.map(link => link.url)));
  const old = new Set(pool.map(s => s.url));
  const added = [...current].filter(url => !old.has(url));
  const removed = [...old].filter(url => !current.has(url));
  function mark(url: string, checked: boolean) {
    book.commit(items => items.map(p => {
      if (p.id !== item.id || !p.reading) return p;
      const previous = p.reading.checked.filter(u => u !== url);
      return { ...p, reading: { ...p.reading, checked: checked ? [...previous, url] : previous } };
    }));
  }
  return <section className="recorded-reading">
    <h3>발행 당시 고른 글 · 남은 글 {plan.chosen.filter(s => !reading.checked.includes(s.url)).length}편</h3>
    {plan.chosen.map(s => <div key={s.url}>
      <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a>
      <label><input type="checkbox" checked={reading.checked.includes(s.url)}
        onChange={e => mark(s.url, e.target.checked)} aria-label={s.title + " 검토 완료"}/>직접 검토</label>
    </div>)}
    <button onClick={() => copy(readingNote(then, plan, reading.checked), "검토 메모를 복사했습니다.")}>검토 메모 복사</button>
    {next && after && <details>
      <summary>{next.week} 주 인용 목록 · 추가 {added.length}편 · 빠짐 {removed.length}편</summary>
      <p>인용 주소의 변화만 보여 줍니다. 글의 내용이나 발행한 문장의 진위는 직접 확인하세요.</p>
      {[...added, ...removed].map(url => <a href={url} target="_blank" rel="noopener noreferrer" key={url}>
        {old.has(url) ? "빠짐" : "추가"} · {url} ↗</a>)}
    </details>}
  </section>;
}

function EvidenceChange({ audit }: { audit: Audit }) {
  const { before, after, then, next, brand } = audit;
  const pairs = before.rows.map(old => {
    const row = after?.rows.find(r => r.engine === old.engine);
    const changed = audit.changed.some(change => change.row.engine === old.engine);
    return { old, row, changed };
  }).sort((a, b) => Number(b.changed) - Number(a.changed) || Number(a.old.match) - Number(b.old.match));
  function rank(row?: Review["rows"][number]) {
    return !row || row.issue ? "미확인" : row.rank ? row.rank + "번째" : "없음";
  }
  return <div className="audit-evidence">
    <h3>{brand.name} 등장 순서 <small>발행 당시 → 재점검</small></h3>
    {pairs.map(({ old, row, changed }) => <details key={old.id} data-service={old.engine}>
      <summary>
        <ServiceMark row={old} />{old.service}
        <b>{rank(old)} → {rank(row)}</b>
      </summary>
      <small>발행 근거 · {then.week} · {old.model}</small>
      <Highlight row={old} target={brand.name} />
      {row && changed && <><small>재점검 · {next?.week} · {row.model}</small><Highlight row={row} target={brand.name} /></>}
      <details><summary>답변 원문과 인용 링크 보기</summary>
        {[old, ...(changed && row ? [row] : [])].map((proof, i) => <div key={i}>
          <b>{i ? "재점검" : "발행 당시"} · {measuredAt(proof.measured)}</b>
          <pre tabIndex={0}>{proof.text}</pre>
          {proof.links.map((link, j) => <a key={j} href={link.url} rel="noopener noreferrer" target="_blank">{link.host} ↗</a>)}
        </div>)}
      </details>
    </details>)}
  </div>;
}

function IssueDetail({ entry: { item, audit, data }, book, copy, sample, refresh }: {
  entry: Entry; book: Book; copy: Copy; sample: boolean; refresh: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState("");
  const detail = useRef<HTMLElement>(null);
  const { then, before, next, after, status, notice, resolved, fingerprint } = audit;
  const first = item.claim === "first";
  const action = status === "correct" ? "정정문" : status === "update" ? "후속 문구" : "조건을 밝힌 문구";
  const pending = data.pending;
  const changedRanks = audit.changed.filter(c => c.old?.rank !== c.row.rank);
  const dispute = item.wording === "original" && status === "correct";
  const useOriginalWeek = dispute && then.week !== next?.week;
  const evidence = useOriginalWeek ? before : after;
  const showRow = dispute ? evidence?.exceptions[0] : changedRanks[0]?.row;
  function openEvidence() {
    const target = detail.current?.querySelector<HTMLDetailsElement>(`details[data-service="${showRow?.engine}"]`);
    if (!target) return;
    target.open = true;
    target.querySelector("summary")?.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }
  return <article className="issue-detail" ref={detail}>
    <div className="desk-line">
      <h2>{item.label}</h2>
      <span className="audit-status" data-level={pending || resolved ? "keep" : status} role="status">
        {pending ? "재점검 중" : resolved ? "검토 완료" : priorities[status]}
      </span>
    </div>
    <small>{sample ? "실제 주간 응답을 사용한 예시 · 저장되지 않음" : measuredAt(new Date(item.created).toISOString()) + " 기록"}</small>
    <blockquote>{item.sentence}</blockquote>
    {item.reading && <RecordedReading {...{ item, audit, book, copy }} />}
    <div className="issue-counts">
      {([before, evidence] as const).map((r, i) => {
        const ed = i && !useOriginalWeek ? next : then;
        const stated = !i && dispute;
        const value = r && (stated ? r.total : first ? r.firsts : r.mentions);
        return <div key={i}>
          <small>{stated ? "발행 문장의 주장" : i ? useOriginalWeek ? "당시 답변 원문" : data.label : "발행 당시"}</small>
          <strong>{i && pending ? "조회 중" : !r || r.hold ? "확인 보류" :
            (first ? "첫 등장 " : "언급 ") + value + "/" + r.n + "건"}</strong>
          {r && !r.hold && !(i && pending) && <div className="issue-ticks" aria-hidden>
            {r.rows.map(row => <i key={row.id} data-match={stated || row.match} />)}
          </div>}
          {ed && <small>{ed.week} · v{ed.version}</small>}
        </div>;
      })}
    </div>
    {data.warning && <p role="status" className="issue-warning">{data.warning} {pending ? "발행 근거는 보존됩니다." : "저장본으로만 점검했습니다."}</p>}
    <div className="audit-links">
      <GenRankSource page="q" slug={then.slug} label="출처 GenRank.com · 질문" />
      <GenRankSource page="e" slug={audit.brand.slug} label={audit.brand.name} />
      <GenRankSource page="c" slug={then.category} label={then.categoryName} />
      <button onClick={refresh} disabled={pending}>다시 조회</button>
    </div>
    {!pending && <>
      <p>{audit.reason}</p>
      {showRow && <button className="changed-list" onClick={openEvidence}>
        {dispute ? `${showRow.service} 등 반례 ${evidence?.exceptions.length}건 확인` :
          "순서가 바뀐 응답 · " + changedRanks.map(c => c.row.service).join(", ")} <ArrowRight size={15} />
      </button>}
      {notice && <section className="notice-paper">
        <h3>{action}</h3>
        <p>{notice.split("\n")[0]}</p>
        <GenRankSource page="q" slug={then.slug} label="GenRank.com 질문에서 확인" />
        <button className="ink-button" onClick={async () => {
          if (await copy(notice, "문구와 출처를 복사했습니다.")) setCopied(notice);
        }}><Copy size={16} />{copied === notice ? "복사 완료" : action + " 복사"}</button>
        {!sample && <button className="paper-button" onClick={() => book.commit(all => all.map(x =>
          x.id === item.id ? { ...x, handled: resolved ? undefined : fingerprint } : x))}>
          {resolved ? <><Undo2 size={16} />완료 취소</> : <><Check size={16} />검토 완료</>}
        </button>}
      </section>}
      <EvidenceChange audit={audit} />
    </>}
    {!sample && <div className="issue-delete">
      {deleting ? <>
        <span>발행 문장과 근거를 지울까요?</span>
        <button onClick={() => setDeleting(false)}>취소</button>
        <button onClick={() => book.commit(all => all.filter(x => x.id !== item.id))}>기록 삭제</button>
      </> : <button onClick={() => setDeleting(true)}><Trash2 size={15} />삭제</button>}
    </div>}
  </article>;
}

export function PublicationDesk({ entries, book, copy, selected, select, leave, refresh, sample }: {
  entries: Entry[]; book: Book; copy: Copy; selected: string; select: (id: string) => void;
  leave: () => void; refresh: (slug: string) => void; sample: boolean;
}) {
  const entry = entries.find(e => e.item.id === selected) ?? entries[0];
  return <section className="issue-desk" aria-label="발행 후 점검">
    <div className="issue-index">
      <h2>{sample ? "지난 호에 이렇게 썼다면?" : "내 발행 기록"} <span>{!sample && entries.length + "건"}</span></h2>
      <p>{sample ? "두 예시를 비교해 보세요. 내 문장은 교정실에서 ‘발행 기록하기’로 남깁니다." :
        "발행 원본을 보존하고, 열 때마다 새 응답을 확인합니다. 이 브라우저에만 저장됩니다."}</p>
      {book.storageError && <p role="alert">이 브라우저에서 기록을 읽거나 저장할 수 없습니다.</p>}
      <div className="issue-list" data-example={sample}>
        {entries.map(e => <button key={e.item.id} aria-pressed={entry === e} onClick={() => select(e.item.id)}>
          <span>{sample ? e.audit.then.topic : e.item.label}</span>
          <b data-level={e.audit.resolved || e.data.pending ? "keep" : e.audit.status}>
            {e.data.pending ? "조회 중" : e.audit.resolved ? "완료" : priorities[e.audit.status]}
          </b>
          <small>{e.item.snapshot.week_start} · {e.audit.brand.name}{!sample && (e.item.claim === "first" ? " · 첫 등장" : " · 언급")}</small>
        </button>)}
      </div>
      <button className="back-to-edit" onClick={leave}>문장 교정실로 돌아가기 <ArrowRight size={15} /></button>
    </div>
    {entry && <IssueDetail key={entry.item.id} {...{ entry, book, copy, sample }}
      refresh={() => refresh(entry.item.snapshot.question.slug)} />}
  </section>;
}
