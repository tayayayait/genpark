import { useRef, useState } from "react";
import { ArrowLeftRight, ArrowUpRight, Check, ChevronDown, ChevronsRight, ClipboardCopy, Eye, Minus, RotateCcw } from "lucide-react";
import { comparePair, type Brand, type Claim, type Edition, type PairIds, type Review, type ReviewRow } from "@/domain/review";
import { withJosa } from "@/lib/utils";
import { ServiceMark, ProofLinks } from "./ProofEvidence";

function finding(row: ReviewRow, claim: Claim) {
  return claim === "first" ? row.first?.name : row.rank ? `${row.rank}번째 등장` : "언급 없음";
}

function Marks({ rows, reveal }: { rows: ReviewRow[]; reveal: boolean }) {
  return <span className="sample-marks" aria-hidden>
    {rows.map((row, i) => {
      const masked = !reveal && i >= 2;
      return <i key={row.id} className={masked ? "concealed" : row.match ? "yes" : "no"}
        title={masked ? "아직 펼치지 않은 응답" : `${row.service} · ${row.match ? "일치" : "반례"}`}>
        {masked ? null : row.match ? <Check size={13} /> : <Minus size={13} />}
      </i>;
    })}
  </span>;
}

export function PairStudy({ initial, edition, result, brand, claim, inspect, copy }: {
  initial: PairIds; edition: Edition; result: Review; brand: Brand; claim: Claim;
  inspect: (row: ReviewRow) => void; copy: (text: string, message: string) => void;
}) {
  const [ids, setIds] = useState(initial);
  const [previous, setPrevious] = useState<ReviewRow | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState(2);
  const list = useRef<HTMLDetailsElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const sample = comparePair(result, ids);
  if (!sample) return null;
  const { chosen, remaining, hits, remainingHits, pairs, unanimousPairs, overturned, swapsLost } = sample;
  const shared = pairs.flatMap(({ a, b }) => {
    if (!a.first || !b.first || a.first.id === b.first.id) return [];
    const common = a.links.find(link => b.links.some(other => other.url === link.url));
    return common ? [{ a, b, common }] : [];
  })[0];
  const replacement = overturned ? remaining.find(row => !row.match) : null;
  const target = withJosa(brand.name, "을/를") + (claim === "first" ? " 먼저 언급" : " 언급");
  const first = remaining[0].first;
  const common = claim === "first" && first && remaining.every(r => r.first?.id === first.id);
  const conclusion = common
    ? `나머지 ${remaining.length}곳에서는 모두 ${withJosa(first.name, "이/가")} 먼저 나왔습니다.`
    : `나머지 ${remaining.length}곳 중 ${remainingHits}곳이 ${target}했습니다.`;
  const groups = [2, 1, 0].map(count => pairs.filter(pair => pair.matches === count));
  const message = [
    `${chosen.map(row => row.service).join(" · ")} 중 ${hits}곳이 ${target}했습니다.`,
    conclusion,
    `전체 ${result.n}건에서 두 곳 모두 일치하는 조합은 ${pairs.length}쌍 중 ${unanimousPairs}쌍입니다.`,
    "", result.sourceCopy,
  ].join("\n");
  function choose(next: PairIds) {
    setPrevious(null);
    setIds(next);
  }
  function showPair(next: PairIds) {
    choose(next);
    if (list.current) list.current.open = false;
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "nearest" });
  }

  return <section className="pair-study" aria-label="두 답변과 전체 응답 비교">
    <h2 tabIndex={-1} ref={top}>두 답변만 봤다면?</h2>
    {shared && <div className="read-pair">
      <strong>같은 글을 인용해도 첫 이름이 달라요.</strong>
      <button onClick={() => showPair([shared.a.id, shared.b.id])}>{shared.a.service}와 {shared.b.service} 비교</button>
      <a href={shared.common.url} target="_blank" rel="noopener noreferrer">{shared.common.host} <ArrowUpRight size={13}/></a>
    </div>}
    <p className="pair-intro">{claim === "first" ? "두 서비스에서 맨 먼저 나온 이름을 비교하세요." :
      `두 서비스의 답변에 ${withJosa(brand.name, "이/가")} 나오는지 확인하세요.`}</p>
    <div className="choice-pair">
      {chosen.map((row, i) => <div className="choice" key={i}>
        <label><ServiceMark row={row} />
          <select aria-label={i ? "두 번째 서비스" : "첫 번째 서비스"} value={row.id}
            onChange={event => choose(i ? [ids[0], event.target.value] : [event.target.value, ids[1]])}>
            {result.rows.map(r => <option key={r.id} value={r.id} disabled={r.id === ids[1 - i]}>{r.service}</option>)}
          </select><ChevronDown size={15} />
        </label>
        <button onClick={() => inspect(row)} aria-label={row.service + " 원문 보기"}>
          <strong className={row.match ? "agree" : "disagree"}>{finding(row, claim)}</strong><ArrowUpRight size={15} />
        </button>
      </div>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <div className="pair-ratio">
        <Marks rows={chosen} reveal />
        <span className="join-line" />
        <Marks rows={[...chosen, ...remaining]} reveal={expanded} />
        <div><span>선택한 답변</span><b>{hits}<em> / 2</em></b></div>
        <ChevronsRight size={23} strokeWidth={1.6} aria-hidden />
        <div><span>전체 답변</span><b className={expanded && hits + remainingHits < result.n ? "disagree" : ""}>
          {expanded ? hits + remainingHits : "?"}<em> / {result.n}</em></b></div>
      </div>
      <p className="pair-caption">{target}한 응답 수</p>
      {expanded && <div id="sample-outcome" className="reveal-note" tabIndex={-1}>
        <strong>{overturned ? "두 곳만 보면 맞지만, 전체로는 틀립니다." :
          hits + remainingHits === result.n ? "전체에서도 ‘모두’가 맞습니다." : "고른 두 답변에서 이미 반례가 나옵니다."}</strong>
        <p>{conclusion}</p>
        {overturned && swapsLost === remaining.length * 2 && <p>둘 중 어느 한 곳을 바꿔도 ‘모두’는 성립하지 않습니다.</p>}
        {previous && <p>{previous.service} → {chosen[0].service} · 일치한 답변이 2건에서 1건으로 바뀌었습니다.</p>}
      </div>}
    </div>
    <ProofLinks edition={edition} />
    {!expanded ? <button className="reveal-pair" onClick={() => {
      setExpanded(true);
      requestAnimationFrame(() => {
        const summary = document.getElementById("sample-outcome");
        summary?.focus({ preventScroll: true });
        summary?.scrollIntoView({ block: "nearest" });
      });
    }}>
      <Eye size={18} />나머지 {remaining.length}건 펼치기
    </button> : <>
      {replacement && <button className="swap" onClick={() => {
        setPrevious(chosen[0]);
        setIds([replacement.id, chosen[1].id]);
      }}><ArrowLeftRight size={15} /> {chosen[0].service} 대신 {replacement.service} 선택하기</button>}
      {previous && <button className="swap" onClick={() => choose([previous.id, chosen[1].id])}>
        <RotateCcw size={15} /> {previous.service} 다시 선택
      </button>}
      <div className="others">
        {remaining.map(row => <button key={row.id} onClick={() => inspect(row)}>
          <ServiceMark row={row} /><span>{row.service}</span>
          <b className={row.match ? "agree" : "disagree"}>{finding(row, claim)}</b><ArrowUpRight size={14} />
        </button>)}
      </div>
      <div className="pair-tools">
        <button onClick={() => copy(message, "비교한 서비스와 근거, 교정문을 복사했습니다.")}><ClipboardCopy size={16} />검증 메모 복사</button>
        <button onClick={() => { setExpanded(false); setFilter(2); showPair(initial); }}><RotateCcw size={15} />처음부터</button>
      </div>
    </>}
    <details ref={list} className="combinations">
      <summary>두 곳 모두 일치한 조합 <b>{unanimousPairs} / {pairs.length}쌍</b></summary>
      {overturned && <p>지금 고른 두 곳 중 한 곳만 바꾸는 {2 * remaining.length}가지 경우 중 {swapsLost}가지에서 ‘모두’가 성립하지 않습니다.</p>}
      <div className="pair-options">
        {groups.map((group, i) => <button key={i} aria-pressed={filter === 2 - i} onClick={() => setFilter(2 - i)}>
          <span>{["두 곳 모두", "한 곳만", "두 곳 다 아님"][i]} <b>{group.length}쌍</b></span>
          <span className="pair-strip" aria-hidden>{pairs.map((_, j) => <i className={j < group.length ? "filled" : ""} key={j} />)}</span>
        </button>)}
      </div>
      <div className="pair-result" aria-live="polite">
        {groups[2 - filter].map(({a, b}) =>
          <button key={a.id + b.id} onClick={() => showPair([a.id, b.id])}>
            {a.service} · {b.service}<span>선택</span>
          </button>)}
        {!groups[2 - filter].length && <p>이 조건에 맞는 조합이 없습니다. 다른 범위를 골라 보세요.</p>}
      </div>
      <p>같은 측정 주의 응답을 두 개씩 짝지었습니다. 다음 응답의 확률이나 제품 품질을 뜻하지 않습니다.</p>
    </details>
  </section>;
}
