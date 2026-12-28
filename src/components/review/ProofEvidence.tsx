import { ArrowUpRight, Check, ChevronDown, CircleHelp, Minus } from "lucide-react";
import { cleanMarkdownForDisplay, withJosa } from "@/lib/utils";
import { type Brand, type Claim, type Edition, type Review, type ReviewRow } from "@/domain/review";
import { GenRankSource } from "@/components/ui/GenRankSource";

export function ProofLinks({ edition, brand }: { edition: Edition; brand?: Brand }) {
  return <div className="proof-links" aria-label={edition.week + " 측정 주 출처"}>
    <span>{edition.week} · v{edition.version}</span>
    <GenRankSource page="q" slug={edition.slug} label="출처 GenRank.com" />
    {brand && <GenRankSource page="e" slug={brand.slug} label={brand.name} />}
  </div>;
}

export function ServiceMark({ row }: { row: ReviewRow }) {
  const icon = row.engine;
  return <span className={`service-mark ${icon}`} aria-hidden="true">
    {icon === "claude" ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
      {[0, 25, 53, 81, 106, 129, 158].map(angle =>
        <path key={angle} transform={`rotate(${angle} 12 12)`} d="M2 12h20" />)}
    </svg> : icon === "gemini" ? <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0" /></svg>
    : icon === "chatgpt" ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      {[0,60,120,180,240,300].map(angle => <path key={angle} transform={`rotate(${angle} 12 12)`} d="M8.4 14V6a5 5 0 0 1 9.5-1.2L12 8.1" />)}
    </svg> : icon === "google_aio" ? "G" : icon?.startsWith("naver") ? "N" : "?"}
  </span>;
}

export function measuredAt(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "시각 미확인";
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23", timeZone: "Asia/Seoul",
  }).format(date) + " KST";
}

export function Highlight({ row, target }: { row: ReviewRow; target: string }) {
  const text = cleanMarkdownForDisplay(row.text);
  const keyword = row.first?.name || target;
  const at = text.indexOf(keyword);
  const start = Math.max(0, at - 36);
  const end = start + 155;
  return <blockquote>{start > 0 && "…"}{at === -1 ? text.slice(0, end) : <>
    {text.slice(start, at)}<mark>{keyword}</mark>{text.slice(at + keyword.length, end)}
  </>}{end < text.length && "…"}</blockquote>;
}

export function Evidence({ edition, brand, result, claim, open, onOpen }: {
  edition: Edition; brand: Brand; result: Review; claim: Claim;
  open: string | null; onOpen: (id: string | null) => void;
}) {
  const ordered = [...result.rows].sort((a, b) =>
    Number(!a.issue) - Number(!b.issue) || Number(a.match) - Number(b.match));
  return <aside className="evidence" id="responses" aria-label="AI 응답 근거">
    <div className="tally">
      {(["mention", "first"] as const).map(key => {
        const value = key === "first" ? result.firsts : result.mentions;
        return <div key={key}>
          <div className="stat-line">
            <span>{key === "first" ? "첫 등장" : "언급"}</span>
            <strong>{value}<small> / {result.n}</small></strong>
          </div>
          <div aria-hidden="true" className={value === result.n ? "marks complete" : "marks"}>
            {ordered.map((r, i) => <i key={i} className={i < value ? "filled" : i >= result.n ? "missing" : ""} />)}
          </div>
        </div>;
      })}
    </div>
    <ProofLinks edition={edition} brand={brand} />
    <div className="service-list">
      <div className="evidence-columns"><span>서비스</span><span>{claim === "first" ? "처음 나온 이름" : brand.name + " 등장"}</span><span>판정</span></div>
      {ordered.map((row, i) => {
        const expanded = open === row.id;
        return <div className={expanded ? "service open" : "service"} key={row.id + i}>
          <button id={`service-${row.engine}`} aria-expanded={expanded} aria-controls={`response-${i}`}
            className="evidence-columns response-toggle" onClick={() => onOpen(expanded ? null : row.id)}>
            <b><ServiceMark row={row} />{row.service}</b>
            <span>{row.issue ? "확인 불가" : claim === "first" ? row.first?.name : row.rank ? `${row.rank}번째` : "언급 없음"}</span>
            <strong className={row.match ? "agree" : row.issue ? "unknown" : "disagree"}>
              {row.issue ? <CircleHelp /> : row.match ? <Check /> : <Minus />}
              {row.issue ? "보류" : row.match ? "일치" : "반례"}
            </strong>
            <ChevronDown className="fold" size={16} aria-hidden />
          </button>
          <div id={`response-${i}`} hidden={!expanded} className="excerpt">
            <strong>{row.issue || `${withJosa(brand.name, "은/는")} ${row.rank ? `${row.rank}번째로 등장합니다.` : "답변의 브랜드 목록에 없습니다."}`}</strong>
            {row.text && <>
              <Highlight row={row} target={brand.name} />
              <div className="model">{row.model} · {measuredAt(row.measured)}</div>
              <GenRankSource page="q" slug={edition.slug} label={"GenRank.com · " + edition.topic + " 질문 보기"} />
              <details>
                <summary>원문 전체와 출처 {row.links.length}건 보기</summary>
                <pre tabIndex={0} aria-label={row.service + " 답변 원문"}>{row.text}</pre>
                {row.links.map((link, idx) => <a key={idx} target="_blank" rel="noopener noreferrer" href={link.url} title={link.title}>
                  {idx + 1}. {link.host} <ArrowUpRight size={13} />
                </a>)}
                {!row.links.length && <p>이 응답에 첨부된 출처가 없습니다.</p>}
              </details>
            </>}
          </div>
        </div>;
      })}
    </div>
    <p className="method-note">첫 등장은 GenRank가 기록한 답변 속 이름의 순서입니다. 추천 강도나 제품 품질을 뜻하지 않습니다.</p>
  </aside>;
}
