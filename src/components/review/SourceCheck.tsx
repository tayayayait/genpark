import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, CircleHelp, Copy, RefreshCw, X } from "lucide-react";
import { GenRankSource } from "@/components/ui/GenRankSource";
import { prepareEdition, reviewSentence, type Brand, type Claim, type Edition, type Review, type ReviewRow } from "@/domain/review";
import { compareSources, readSourceResult, type ReviewFailure } from "@/domain/review-source";
import { Highlight, measuredAt, ServiceMark } from "./ProofEvidence";

type Context = { edition: Edition; result: Review; brand: Brand; claim: Claim };

export function SourceTrail({ edition, result, brand, claim, inspect, run }: Context & {
  inspect: (row: ReviewRow) => void; run: () => void;
}) {
  return <section className="study trace">
    <h2>이 숫자를 어떻게 셌나요?</h2>
    <p>GenRank 질문별 API에서 {edition.week} 측정 주의 원문을 가져왔습니다.
      이름이 비슷한 브랜드는 ID로 구분하고 답변에 등장한 순서를 읽습니다.</p>
    <ol className="rank-trace" aria-label={brand.name + " 등장 순서"}>
      {result.rows.map(row => <li key={row.id}>
        <button onClick={() => inspect(row)} aria-label={`${row.service} · ${brand.name} ${row.issue || (row.rank ? row.rank + "번째" : "언급 없음")} · 근거 보기`}>
          <ServiceMark row={row} /><b className={row.match ? "agree" : row.issue ? "unknown" : "disagree"}>
            {row.issue ? "보류" : row.rank ? `${row.rank}번째` : "없음"}
          </b>
        </button>
      </li>)}
    </ol>
    <p>{brand.name} · {claim === "first" ? "첫 등장" : "언급"} <b>{claim === "first" ? result.firsts : result.mentions}/{result.n}건</b>
      {result.hold && " · 확인할 수 없는 응답이 있어 판정 보류"}</p>
    <details className="api-trace">
      <summary>API 경로와 집계 기준</summary>
      <code>GET /api/v2/questions/{edition.slug}/results?language=ko</code>
      <p>측정 방식 v{edition.version} · 같은 질문과 주차의 응답에서 role이 answer인 항목만 확인합니다. 선택한 브랜드 ID가 있으면 언급, rank가 1이면 첫 등장입니다. 광고 순위나 품질 평가와 무관합니다.</p>
      <p>원문·순서가 빠진 응답은 집계에서 제외하고 확정 문장도 만들지 않습니다.</p>
      <GenRankSource page="q" slug={edition.slug} label="출처 GenRank.com · 질문 보기" />
    </details>
    <button className="revisit" onClick={run} aria-haspopup="dialog"><RefreshCw size={15} /> 최신 원문 대조</button>
  </section>;
}

type State = { status: "loading" | "slow" } | { status: "error"; reason: ReviewFailure } |
  { status: "ready"; current: Edition; checkedAt: number; source: "api" | "cache" };

const reasons: Record<ReviewFailure, [string, string]> = {
  empty: ["아직 공개된 응답이 없습니다", "빈 결과를 ‘언급 0건’으로 세지 않습니다. 측정이 끝난 뒤 다시 확인해 주세요."],
  partial: ["여섯 답변이 모두 확인되지 않았습니다", "누락되거나 중복된 응답이 있어 새 집계를 보류합니다."],
  stale: ["저장본보다 이전 자료가 도착했습니다", "기존 자료를 유지했습니다. 다음 주차가 공개되면 다시 확인해 주세요."],
  invalid: ["원문의 형식을 확인하지 못했습니다", "주차나 응답 구성이 맞지 않아 새 자료를 반영하지 않았습니다."],
  offline: ["실시간 조회가 연결되지 않은 환경입니다", "저장된 측정 자료로 교정할 수 있습니다. 최신 응답은 GenRank 질문 페이지에서 직접 확인하세요."],
  quota: ["조회 한도에 도달했습니다", "추가 요청을 멈췄습니다. 한도가 갱신된 뒤 다시 확인해 주세요."],
  timeout: ["원문 조회 시간이 초과됐습니다", "기다리던 요청을 중단했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요."],
  unavailable: ["GenRank 원문을 가져오지 못했습니다", "네트워크 연결이나 API 응답에 문제가 있습니다. 잠시 후 다시 시도해 주세요."],
};

export function SourceStatus({ state, week, retry, useSaved }: {
  state: Exclude<State, { status: "ready" }>; week: string;
  retry: () => void; useSaved: () => void;
}) {
  const failure = state.status === "error" && state.reason;
  const [headline, hint] = failure ? reasons[failure] : state.status === "slow" ?
    ["응답이 평소보다 늦어지고 있습니다", "기다리거나 저장본으로 돌아갈 수 있습니다. 돌아가면 조회를 중단합니다."] :
    ["GenRank 원문을 확인하는 중입니다…", "질문과 주차, 서비스별 답변의 누락 여부를 확인합니다."];
  return <div className="source-notice">
    <div role={failure ? "alert" : "status"} aria-atomic="true">
      <strong>{failure ? <CircleHelp size={18} /> : <RefreshCw size={18} className="checking" />}{headline}</strong>
      <p>{hint}</p>
      <p>{week} 저장본과 작성 중인 내용은 그대로 유지됩니다.</p>
    </div>
    <div className="notice-actions">
      {failure && failure !== "offline" && failure !== "quota" &&
        <button className="ink-button" onClick={retry}><RefreshCw size={15} />다시 시도</button>}
      <button className="paper-button" onClick={useSaved}>저장본으로 돌아가기</button>
    </div>
  </div>;
}

function RawText({ label, row, brand }: { label: string; row: ReviewRow; brand: Brand }) {
  return <div className="source-text">
    <b>{label}</b>
    <p>{row.model} · {measuredAt(row.measured)}</p>
    {row.issue && <p className="unknown">{row.issue}</p>}
    <Highlight row={row} target={brand.name} />
    <details><summary>원문 전체와 인용 링크 {row.links.length}건</summary>
      <pre tabIndex={0} aria-label={label + " " + row.service + " 원문"}>{row.text}</pre>
      {row.links.map((link, i) => <a key={i} href={link.url} target="_blank" rel="noopener noreferrer">
        {i + 1}. {link.host}<ArrowUpRight size={13} />
      </a>)}
    </details>
  </div>;
}

function rank(row?: ReviewRow) {
  return !row || row.issue ? "미확인" : row.rank ? `${row.rank}번째` : "없음";
}

function Comparison({ edition, result, brand, claim, current, copy, fallback, earlier = false }: Context & {
  current: Edition; copy: (text: string) => Promise<boolean>; fallback: boolean; earlier?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const activeBrand = current.brands.find(b => b.id === brand.id);
  const after = reviewSentence(current, activeBrand ?? brand, claim);
  const diff = compareSources(edition, current, result, after);
  if (!diff) return <p role="alert">질문이나 측정 주가 맞지 않아 대조를 중단했습니다.</p>;
  const label = fallback ? "최신 저장본" : "조회한 원문";
  const missing = !activeBrand;
  const beforeLabel = earlier ? "이전 저장본" : "선택한 저장본";
  return <>
    <div className="compare-counts">
      {[result, after].map((r, i) => <div key={i}>
        <span>{i ? label : beforeLabel}</span>
        <strong>{i && missing ? "브랜드 미확인" : `${claim === "first" ? "첫 등장" : "언급"} ${claim === "first" ? r.firsts : r.mentions}/${r.n}건`}</strong>
        <small>{i ? current.week : edition.week} · v{i ? current.version : edition.version}</small>
      </div>)}
    </div>
    {diff.differentSetup && <p className="unknown">질문, 측정 방식 또는 서비스 구성이 달라 단순 증감으로 해석할 수 없습니다.</p>}
    <p role="status">{diff.count ? `원문이나 근거가 달라진 서비스가 ${diff.count}곳입니다.` :
      "모든 서비스의 원문, 등장 순서와 인용 링크가 같습니다."} 행을 열어 확인하세요.</p>
    <div className="source-rows">
      {diff.changes.map(({row, old, changed}) => <details key={row.id}>
        <summary><ServiceMark row={row} />{row.service}
          <span>{rank(old)} → {rank(row)}</span>
          <b className={changed ? "disagree" : "agree"}>{changed ? rank(old) === rank(row) ? "근거 변경" : "순서 변경" : "같음"}</b><ChevronDown size={16} />
        </summary>
        {old && changed && <RawText label={beforeLabel} row={old} brand={brand} />}
        <RawText row={row} label={label} brand={activeBrand ?? brand} />
      </details>)}
    </div>
    {after.hold ? <p className="unknown">{missing ? "같은 브랜드 ID를 찾지 못했습니다." : "원문이나 순서가 불분명합니다."} 이 자료의 교정문 복사를 보류합니다.</p> :
      <div className="compared-copy">
        <strong><Check size={16} /> {label} 기준 교정문</strong>
        <p>{after.suggestion}</p>
        <button className="ink-button" onClick={async () => setCopied(await copy(after.sourceCopy))}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          <span aria-live="polite">{copied ? "교정문과 출처 복사 완료" : "이 문장과 출처 복사"}</span>
        </button>
      </div>}
  </>;
}

export function SourceCheck({ edition, editions, result, brand, claim, copy, close }: Context & {
  editions: Edition[]; copy: (text: string) => Promise<boolean>; close: () => void;
}) {
  const latest = editions[0];
  // Keep the current selection intact even on a deployment without an API key.
  const baseline = edition.week < latest.week ? edition :
    editions.find(q => q.week < edition.week && q.brands.some(b => b.id === brand.id));
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const slow = setTimeout(() => { if (active) setState({ status: "slow" }); }, 1800);
    const timer = setTimeout(() => controller.abort(), 11000);
    async function load(): Promise<State> {
      const response = await fetch("/api/review/latest?" + new URLSearchParams({ slug: edition.slug }), {
        cache: "no-store", signal: controller.signal,
      });
      if (response.status === 204) return { status: "error", reason: "empty" };
      if (response.status === 429) return { status: "error", reason: "quota" };
      if (response.status === 504) return { status: "error", reason: "timeout" };
      const body: unknown = await response.json();
      const parsed = readSourceResult(body, edition.slug, latest.week);
      if (!parsed.ok) return { status: "error", reason: parsed.reason };
      if (!response.ok) return { status: "error", reason: "unavailable" };
      return { status: "ready", current: prepareEdition(parsed.data), checkedAt: parsed.checkedAt, source: parsed.source };
    }
    // A mount discarded in the same turn (including React strict mode) must not start a request.
    queueMicrotask(async () => {
      if (!active) return;
      try {
        const value = await load();
        if (active) setState(value);
      } catch {
        if (active) setState({ status: "error", reason: controller.signal.aborted ? "timeout" : "unavailable" });
      } finally {
        clearTimeout(timer);
        clearTimeout(slow);
      }
    });
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(slow);
      controller.abort();
    };
  }, [edition.slug, latest.week, attempt]);

  return <dialog ref={dialog} onClose={close} aria-labelledby="comparison-title" className="proof-modal source-modal">
    <div className="desk-line">
      <h2 id="comparison-title">최신 원문 대조</h2>
      <button className="icon-action" aria-label="대조 닫기" onClick={() => dialog.current?.close()}><X size={22} /></button>
    </div>
    <strong>{edition.text}</strong>
    <p>{brand.name} · {claim === "first" ? "첫 등장" : "언급"} · 선택한 측정 주 {edition.week}</p>
    {state.status !== "ready" && <SourceStatus state={state} week={edition.week}
      retry={() => { setState({ status: "loading" }); setAttempt(n => n + 1); }}
      useSaved={() => dialog.current?.close()} />}
    {state.status === "ready" && <>
      <p className="checked-at">{state.source === "cache" ? "서버 캐시 · 30분 이내" : "GenRank API v2 직접 조회"} · {measuredAt(new Date(state.checkedAt).toISOString())}</p>
      <Comparison {...{ edition, result, brand, claim, copy }} current={state.current} fallback={false} />
    </>}
    {state.status === "error" && baseline && <>
      <p><b>저장해 둔 두 주의 자료를 비교합니다.</b> 다음은 서버에 저장된 원문만 사용한 결과입니다.</p>
      <Comparison edition={baseline} result={reviewSentence(baseline, brand, claim)}
        {...{ brand, claim, copy }} current={latest} fallback earlier={baseline.week !== edition.week} />
    </>}
    <GenRankSource page="q" slug={edition.slug} label="출처 GenRank.com · 질문 원문 열기" />
  </dialog>;
}
