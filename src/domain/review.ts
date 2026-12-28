import { withJosa } from "@/lib/utils";
import { normalizeEngineId } from "./analytics";
import type { AiEngineId } from "./types";
import topics from "./review-topics.json";

export const reviewTopics = topics;
export const services: Record<AiEngineId, string> = {
  chatgpt: "ChatGPT", gemini: "Gemini", claude: "Claude",
  google_aio: "Google AI 요약", naver_tab: "네이버 AI 탭", naver: "네이버 AI 브리핑",
};
export const claims = { first: "모두 먼저 언급", mention: "모두 언급" } as const;
export type Claim = keyof typeof claims;
export type Brand = { id: string; name: string; slug: string };
type Entity = Brand & { rank: number | null; role: string };
export type RawQuestion = {
  question: { slug: string; text: string; categories: string[] };
  week_start: string;
  methodology_version: string;
  models: { model_id: string; name: string }[];
  responses: {
    model_id: string; week_start: string; status: string; measured_at: string;
    response_text: string; entities: Entity[]; citations: { url: string; title?: string | null }[];
  }[];
};

function safeLinks(citations: RawQuestion["responses"][number]["citations"]) {
  return (citations ?? []).flatMap(({ url, title }) => {
    try {
      const link = new URL(url);
      if (!["http:", "https:"].includes(link.protocol) || link.username || link.password) return [];
      return [{ url: link.href, host: link.hostname.replace(/^www\./, ""), title: title || link.hostname }];
    } catch {
      return [];
    }
  });
}

// A row must map uniquely to an expected service for this question and week.
// Text matching would confuse 토스 with 토스뱅크. Never infer order from a substring.
export function prepareEdition(raw: RawQuestion) {
  const topic = topics.find(item => item.slug === raw.question.slug);
  if (!topic) throw new Error("지원하지 않는 질문입니다.");
  const sameWeek = raw.responses.filter(r => r.week_start === raw.week_start);
  const expected = raw.models.map(model => normalizeEngineId(model.model_id));
  const unexpected = sameWeek.some(r => !raw.models.some(m => m.model_id === r.model_id));
  const rows = raw.models.map(model => {
    const engine = normalizeEngineId(model.model_id);
    const matching = sameWeek.filter(row => row.model_id === model.model_id);
    const row = matching[0];
    const answers = (row?.entities ?? []).filter(e => e.role === "answer");
    const first = answers.find(e => e.rank === 1);
    let issue = "";
    if (!engine) issue = "식별할 수 없는 서비스";
    else if (expected.filter(id => id === engine).length !== 1 || matching.length > 1) issue = "서비스 중복";
    else if (!row || row.status !== "ok" || !row.response_text?.trim()) issue = "이번 주 원문 누락";
    else if (!first || answers.some(e => !e.id || !e.name || !e.slug || !Number.isInteger(e.rank) || (e.rank ?? 0) < 1)
      || new Set(answers.map(e => e.rank)).size !== answers.length
      || new Set(answers.map(e => e.id)).size !== answers.length) issue = "등장 순서 미확인";
    return {
      engine, model: model.name, service: engine ? services[engine] : model.name,
      id: model.model_id, issue, text: row?.response_text ?? "", measured: row?.measured_at ?? "",
      first: issue ? undefined : first, answers, links: safeLinks(row?.citations),
    };
  });
  const brands = new Map<string, Brand>();
  for (const row of rows) {
    if (row.issue) continue;
    for (const { id, name, slug } of row.answers) brands.set(id, { id, name, slug });
  }
  const list = [...brands.values()];
  const count = (brand: Brand) => rows.filter(row => row.answers.some(e => e.id === brand.id)).length;
  list.sort((a, b) => Number(b.name === topic.brand) - Number(a.name === topic.brand) || count(b) - count(a));
  return {
    ...topic, text: raw.question.text, category: raw.question.categories[0], week: raw.week_start,
    version: raw.methodology_version, rows, brands: list,
    issue: unexpected ? "서비스 구성 불일치" : !rows.length ? "측정 자료 없음" : "",
  };
}

export type Edition = ReturnType<typeof prepareEdition>;
export type Selection = { week: string; slug: string; brand: string; claim: Claim };

export function reviewPath({ slug, week, brand, claim }: Selection) {
  return `/review/${encodeURIComponent(slug)}?${new URLSearchParams({ week, brand, claim })}`;
}

export function resolveSelection(editions: Edition[], slug: string, params: Partial<Omit<Selection, "slug">> = {}) {
  const choices = editions.filter(q => q.slug === slug).sort((a, b) => b.week.localeCompare(a.week));
  const edition = params.week === undefined ? choices[0] : choices.find(q => q.week === params.week);
  const claim = params.claim ?? "first";
  if (!edition || (claim !== "first" && claim !== "mention")) return null;
  const brand = params.brand === undefined ? edition.brands[0] : edition.brands.find(b => b.slug === params.brand);
  if (!brand) return null;
  return { edition, brand, claim, choices };
}

export function questionSource(slug: string) {
  return `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
}

export function dateLabel(week: string) {
  const [year, month, day] = week.split("-");
  return `${year}년 ${Number(month)}월 ${Number(day)}일`;
}

export function manuscript(edition: Edition, brand: Brand, claim: Claim) {
  const n = edition.rows.length;
  return `${withJosa(edition.topic, "을/를")} 물었더니 AI ${n === 6 ? "여섯 " : n}곳 모두 ${withJosa(brand.name, "을/를")} ${claim === "first" ? "먼저 " : ""}언급했다.`;
}

// Match a small set of explicit statements only. No free-form interpretation.
export function matchManuscript(edition: Edition, text: string) {
  const compact = (value: string) => value.trim().replace(/[“”"]/g, "").replace(/\s+/g, "").replace(/\.$/, "");
  const input = compact(text);
  if (!input) return null;
  for (const brand of edition.brands) {
    for (const claim of ["first", "mention"] as const) {
      const sentence = manuscript(edition, brand, claim);
      const alternatives = [sentence, sentence.replace(
        withJosa(edition.topic, "을/를") + " 물었더니", edition.topic + " 질문에"
      )];
      if (alternatives.some(value => compact(value).replace("여섯곳", "6곳") === input.replace("여섯곳", "6곳"))) {
        return { brand, claim };
      }
    }
  }
  return null;
}

export function reviewSentence(edition: Edition, brand: Brand, claim: Claim) {
  const rows = edition.rows.map(row => {
    const rank = row.answers.find(answer => answer.id === brand.id)?.rank ?? null;
    const match = row.issue ? null : claim === "first" ? rank === 1 : rank !== null;
    return { ...row, rank, match };
  });
  const valid = rows.filter(row => row.match !== null);
  const total = rows.length;
  const n = valid.length;
  const mentions = valid.filter(row => row.rank !== null).length;
  const firsts = valid.filter(row => row.rank === 1).length;
  const exceptions = valid.filter(row => !row.match);
  const hold = !!edition.issue || n !== total || !n || !edition.brands.some(b => b.id === brand.id);
  const verdict = hold ? "보류" : exceptions.length ? "수정 필요" : "표현 유지";
  const subject = withJosa(brand.name, "이/가");
  const intro = `${dateLabel(edition.week)} 주간 조사에서 ${edition.topic} 질문에 대한 AI 응답 ${n}건`;
  const mentionText = mentions === n ? "모두에" : `중 ${mentions}건에`;
  const detail = firsts === n ? `모두에서 ${subject} 가장 먼저 언급됐다.`
    : `${mentionText} ${subject} 등장했고, ${firsts ? `이 중 ${firsts}건에서 가장 먼저 언급됐다.` : "첫 번째로 등장한 응답은 없었다."}`;
  const suggestion = hold ? "" : `${intro} ${claim === "mention" ? `${mentionText} ${subject} 등장했다.` : detail}`;
  const sourceCopy = hold ? "" : [
    suggestion, "", `질문  “${edition.text}”`,
    `${edition.week} 측정 주 · v${edition.version} · ${brand.name} 언급 ${mentions}/${n}건 · 첫 등장 ${firsts}/${n}건`,
    `출처  GenRank.com · ${questionSource(edition.slug)}`,
    `브랜드  https://www.genrank.com/ko-kr/e/${encodeURIComponent(brand.slug)}`,
  ].join("\n");
  return { rows, total, n, mentions, firsts, exceptions, hold, verdict, suggestion, sourceCopy };
}
export type Review = ReturnType<typeof reviewSentence>;
export type ReviewRow = Review["rows"][number];

export function servicePairs(review: Review) {
  if (review.hold) return [];
  return review.rows.flatMap((a, i) => review.rows.slice(i + 1).map(b => ({
    a, b, firsts: Number(a.rank === 1) + Number(b.rank === 1),
    matches: Number(a.match) + Number(b.match),
  })));
}

export type PairIds = [string, string];

export function defaultPair(review: Review): PairIds | null {
  if (review.hold || review.n < 3) return null;
  // Always start with the same readers' choices, regardless of which brand wins.
  const { rows } = review;
  const first = rows.find(row => row.engine === "chatgpt") ?? rows[0];
  const other = rows.find(row => row.engine === "gemini" && row !== first) ?? rows.find(row => row !== first)!;
  return [first.id, other.id];
}

export function comparePair(review: Review, [idA, idB]: PairIds) {
  if (review.hold || review.n < 3 || idA === idB) return null;
  const a = review.rows.find(row => row.id === idA);
  const b = review.rows.find(row => row.id === idB);
  if (!a || !b) return null;
  const chosen = [a, b];
  const remaining = review.rows.filter(row => !chosen.includes(row));
  const hits = chosen.filter(row => row.match).length;
  const remainingHits = remaining.filter(row => row.match).length;
  const pairs = servicePairs(review);
  const unanimousPairs = pairs.filter(pair => pair.matches === 2).length;
  // Count only single replacements of the original pair, not all possible pairs.
  const swapsLost = hits === 2 ? 2 * (remaining.length - remainingHits) : 0;
  return {
    chosen, remaining, hits, remainingHits, pairs, unanimousPairs, swapsLost,
    overturned: hits === 2 && remainingHits !== remaining.length,
  };
}

export function compareEditions(previous: Edition, current: Edition, brand: Brand, claim: Claim) {
  if (previous.slug !== current.slug || previous.week >= current.week) return null;
  const oldBrand = previous.brands.find(b => b.id === brand.id);
  if (!oldBrand) return null;
  const before = reviewSentence(previous, oldBrand, claim);
  const after = reviewSentence(current, brand, claim);
  const changedSetup = previous.version !== current.version || previous.text !== current.text ||
    before.total !== after.total || before.rows.some(row => !after.rows.some(r => r.id === row.id));
  const changes = after.rows.flatMap(row => {
    const old = before.rows.find(r => r.engine === row.engine);
    if (!old || old.issue || row.issue) return [];
    const incoming = [...new Set(row.links.map(link => link.host))].filter(host => !old.links.some(link => link.host === host));
    const outgoing = [...new Set(old.links.map(link => link.host))].filter(host => !row.links.some(link => link.host === host));
    const changed = old.first?.id !== row.first?.id || old.rank !== row.rank;
    return changed || incoming.length || outgoing.length ? [{ row, old, changed, incoming, outgoing }] : [];
  });
  return { before, after, changes, changedSetup };
}
