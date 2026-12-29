import { manuscript, prepareEdition, reviewSentence, type Brand, type Claim, type Edition, type RawQuestion } from "./review";
import { compareSources, parseReviewSource } from "./review-source";
import { readChoice, readingSources, type ReadingChoice } from "./reading";

export type Wording = "original" | "dated";
export type Publication = {
  id: string;
  label: string;
  created: number;
  brandId: string;
  claim: Claim;
  wording: Wording;
  sentence: string;
  snapshot: RawQuestion;
  handled?: string;
  reading?: ReadingChoice;
};
export const publicationLimit = 24;

// Freeze only public proof and the chosen template. A typed draft is never an input.
export function publicationProof(edition: Edition, brand: Brand, claim: Claim, wording: Wording) {
  const result = reviewSentence(edition, brand, claim);
  if (result.hold) return null;
  const snapshot: RawQuestion = {
    question: { slug: edition.slug, text: edition.text, categories: [edition.category] },
    week_start: edition.week, methodology_version: edition.version,
    models: edition.rows.map(r => ({ model_id: r.id, name: r.model })),
    responses: edition.rows.map(r => ({
      model_id: r.id, week_start: edition.week, status: "ok", measured_at: r.measured,
      response_text: r.text, entities: r.answers.map(({ id, name, role, rank, slug }) => ({ id, name, role, rank, slug })),
      citations: r.links.map(({ url, title }) => ({ url, title })),
    })),
  };
  return { snapshot, brandId: brand.id, claim, wording,
    sentence: wording === "dated" ? result.suggestion : manuscript(edition, brand, claim) };
}

export function readPublications(value: unknown): Publication[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.slice(0, publicationLimit).flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const { id, label, created, brandId, claim, wording, sentence, snapshot, handled } = item;
    if (typeof id !== "string" || !id || id.length > 80 || ids.has(id) ||
        typeof label !== "string" || label.length > 60 ||
        !Number.isSafeInteger(created) || created <= 0 || created > 8.64e15 ||
        (claim !== "mention" && claim !== "first") || (wording !== "dated" && wording !== "original") ||
        typeof sentence !== "string" || (handled !== undefined && typeof handled !== "string")) return [];
    const parsed = parseReviewSource(snapshot, snapshot?.question?.slug);
    if (!parsed.ok) return [];
    const edition = prepareEdition(parsed.data);
    const brand = edition.brands.find(b => b.id === brandId);
    if (!brand) return [];
    const verified = reviewSentence(edition, brand, claim);
    if (verified.hold || sentence !== (wording === "dated" ? verified.suggestion : manuscript(edition, brand, claim))) return [];
    ids.add(id);
    const reading = item.reading && readChoice(item.reading, readingSources(verified.rows));
    return [{ id, label, created, brandId, claim, wording, sentence, snapshot: parsed.data, handled,
      ...(reading ? { reading } : {}) }];
  });
}

export const priorities = { correct: "정정 필요", update: "후속 안내", hold: "비교 보류", keep: "유지" } as const;
export type Decision = keyof typeof priorities;

export function auditPublication(item: Publication, current?: Edition) {
  const then = prepareEdition(item.snapshot);
  const brand = then.brands.find(b => b.id === item.brandId)!;
  const before = reviewSentence(then, brand, item.claim);
  const next = current?.slug === then.slug && current.week >= then.week ? current : undefined;
  const match = next?.brands.find(b => b.id === item.brandId);
  const after = next && match && reviewSentence(next, match, item.claim);
  const diff = next && after && compareSources(then, next, before, after);
  const changed = diff?.changes.filter(c => c.changed) ?? [];
  const sameWeek = next?.week === then.week;
  const dated = item.wording === "dated";
  const countChanged = after && (before.mentions !== after.mentions ||
    (item.claim === "first" && before.firsts !== after.firsts));
  function outcome(status: Decision, reason: string, notice = "") {
    const fingerprint = JSON.stringify([status, next?.week, next?.version, notice,
      changed.map(({ row }) => [row.id, row.rank, row.first?.id, row.measured])]);
    return { then, brand, before, next, after, changed, status, reason, notice, fingerprint,
      resolved: !!notice && item.handled === fingerprint };
  }
  // A later measurement cannot invalidate or repair a past issue on its own.
  if (!dated && before.exceptions.length && !sameWeek) {
    return outcome("correct", "발행 당시에도 ‘모두’와 맞지 않는 답변이 있었습니다.", "바로잡습니다. " + before.sourceCopy);
  }
  if (!next) return outcome("hold", "발행 주차 이후의 자료가 필요합니다.");
  if (!match || !after) return outcome("hold", "같은 브랜드 ID를 확인할 수 없습니다.");
  if (after.hold || !diff) return outcome("hold", "확인되지 않은 답변이 있어 새 문장을 만들지 않습니다.");
  if (diff.differentSetup) {
    return outcome("hold", "질문·측정 방식·서비스 구성이 달라 두 수치를 직접 비교할 수 없습니다.",
      "측정 조건이 달라 지난 결과와 직접 비교할 수 없습니다. " + after.sourceCopy);
  }
  if (sameWeek && (dated ? countChanged : after.exceptions.length)) {
    return outcome("correct", dated ? "같은 측정 주의 집계가 달라졌습니다." : "해당 주차의 답변이 ‘모두’라는 표현과 다릅니다.",
      "바로잡습니다. " + after.sourceCopy);
  }
  if (!sameWeek && (dated ? countChanged : after.exceptions.length)) {
    return outcome("update", dated ? "기존 문장은 발행 주차에 유효합니다. 새 주차의 수치를 덧붙이세요." :
      "발행 당시 맞던 ‘모두’가 이번 주에는 성립하지 않습니다.", "새 측정 결과를 전합니다. " + after.sourceCopy);
  }
  return outcome("keep", sameWeek ? "같은 주의 원문이 발행 문장을 뒷받침합니다." :
    dated ? "이번 주에도 발행 문장에 사용한 수치가 같습니다." : "이번 주 응답도 ‘모두’라는 표현을 뒷받침합니다.");
}
export type Audit = ReturnType<typeof auditPublication>;
