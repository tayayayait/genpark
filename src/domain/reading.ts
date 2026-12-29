import { questionSource, type Edition, type ReviewRow } from "./review";

export type ReadingSource = ReviewRow["links"][number] & { mask: number };
export type ReadingChoice = {
  limit: number;
  selected: string[];
  pinned: string[];
  excluded: string[];
  checked: string[];
};

function count(mask: number) {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
}

// One bit per service, even if a response cites the same URL several times.
export function readingSources(rows: ReviewRow[]) {
  const map = new Map<string, ReadingSource>();
  rows.forEach((row, i) => {
    for (const link of row.links) {
      const item = map.get(link.url);
      if (!item) map.set(link.url, { ...link, mask: 1 << i });
      else {
        item.mask |= 1 << i;
        if (item.title === item.host && link.title !== link.host) item.title = link.title;
      }
    }
  });
  return [...map.values()].sort((a, b) => count(b.mask) - count(a.mask) ||
    a.url.length - b.url.length || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
}

export function initialChoice(sources: ReadingSource[]): ReadingChoice {
  return { limit: 2, selected: sources.slice(0, 2).map(s => s.url), pinned: [], excluded: [], checked: [] };
}

export function coverage(items: ReadingSource[]) {
  return items.reduce((mask, item) => mask | item.mask, 0);
}

// For each reachable subset of six services, retain one shortest list. A greedy
// first choice can block a better pair. Locked links always occupy a slot.
export function bestSources(sources: ReadingSource[], { limit, excluded, pinned }: ReadingChoice) {
  const available = sources.filter(s => !excluded.includes(s.url));
  const fixed = available.filter(s => pinned.includes(s.url)).slice(0, limit);
  const options = new Map<number, ReadingSource[]>([[coverage(fixed), fixed]]);
  for (const item of available) {
    if (fixed.includes(item)) continue;
    for (const [mask, path] of [...options]) {
      const next = mask | item.mask;
      if (path.length === limit || (options.get(next)?.length ?? Infinity) <= path.length + 1) continue;
      options.set(next, [...path, item]);
    }
  }
  let best = fixed;
  let n = count(coverage(best));
  for (const [mask, path] of options) {
    const size = count(mask);
    if (size > n || (size === n && path.length < best.length)) {
      n = size;
      best = path;
    }
  }
  return best;
}

export function readingPlan(rows: ReviewRow[], sources: ReadingSource[], choice: ReadingChoice) {
  const chosen = choice.selected.flatMap(url => sources.filter(s => s.url === url));
  const mask = coverage(chosen);
  const best = bestSources(sources, choice);
  const next = coverage(best);
  const remaining = rows.filter((_, i) => !(mask & (1 << i)));
  const added = rows.filter((_, i) => (next & ~mask) & (1 << i));
  const lost = rows.filter((_, i) => (mask & ~next) & (1 << i));
  const extra = sources.reduce<ReadingSource | undefined>((pick, item) =>
    !choice.excluded.includes(item.url) && count(item.mask & ~mask) > count((pick?.mask ?? 0) & ~mask)
      ? item : pick, undefined);
  return { chosen, mask, best, remaining, added, lost, extra, size: count(mask), gain: count(next) - count(mask) };
}

export function readingNote(edition: Edition, plan: ReturnType<typeof readingPlan>, checked: string[]) {
  const { chosen, size, remaining, extra } = plan;
  return [
    `${edition.topic} · ${edition.week} 측정 주 · v${edition.version} · 출처 검토 메모`,
    `선택한 글을 하나 이상 인용한 답변 ${size}/${edition.rows.length}건 · 직접 검토 ${chosen.filter(s => checked.includes(s.url)).length}/${chosen.length}편`,
    ...chosen.map(s => `[${checked.includes(s.url) ? "검토 완료" : "미검토"}] ${s.title} ${s.url}`),
    `선택한 글을 인용하지 않은 답변 — ${remaining.map(r => r.service).join(", ") || "없음"}`,
    extra ? `다음에 읽을 글 — ${extra.url}` : "",
    "인용 여부만 집계했습니다. 글이 주장을 뒷받침하는지는 직접 확인하세요.",
    `GenRank 질문 ${questionSource(edition.slug)}`,
  ].filter(Boolean).join("\n");
}

// Stored URLs only select links that exist in this exact measurement.
export function readChoice(raw: unknown, sources: ReadingSource[]): ReadingChoice | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<ReadingChoice>;
  if (item.limit !== 1 && item.limit !== 2 && item.limit !== 3) return null;
  const allowed = new Set(sources.map(s => s.url));
  function valid(value: unknown): value is string[] {
    return Array.isArray(value) && value.length <= sources.length &&
      value.every(v => typeof v === "string" && allowed.has(v)) && new Set(value).size === value.length;
  }
  const { selected, pinned, excluded, checked } = item;
  if (!valid(selected) || !valid(pinned) || !valid(excluded) || !valid(checked) ||
    selected.length > item.limit || pinned.some(u => !selected.includes(u)) ||
    selected.some(u => excluded.includes(u))) return null;
  return { limit: item.limit, selected, pinned, excluded, checked };
}
