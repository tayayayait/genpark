import { describe, expect, it } from "vitest";
import raw from "../../data/review-weeks.json";
import {
  compareEditions, comparePair, defaultPair, manuscript, matchManuscript, prepareEdition, reviewPath, reviewSentence,
  servicePairs, type RawQuestion,
} from "@/domain/review";
import { readReview } from "@/infrastructure/genrank/reviews";

const apps = "personal-finance-apps-ko";
const banks = "financial-banks-best-general-3";
const loans = "financial-loans-transactional-general";
const old = "2026-12-20";
const week = "2026-12-27";
const toss = readReview(apps, { week })!;

describe("CiteRay weekly proof sheet", () => {
  it("finds four first-mention counterexamples and 15 actual pairs", () => {
    const { edition, brand } = toss;
    const result = reviewSentence(edition, brand, "first");
    expect(result).toMatchObject({ n: 6, mentions: 6, firsts: 2, hold: false });
    expect(result.exceptions.map(row => row.first?.name)).toEqual(Array(4).fill("뱅크샐러드"));
    const pairs = servicePairs(result);
    expect(pairs).toHaveLength(15);
    expect([0, 1, 2].map(n => pairs.filter(p => p.firsts === n).length)).toEqual([6, 8, 1]);
    expect(reviewSentence(edition, brand, "mention").verdict).toBe("표현 유지");
    expect(manuscript(edition, brand, "first")).toContain("모두 토스를 먼저");
    for (const token of ["2/6", "6/6", edition.text, week, "/ko-kr/q/" + apps]) {
      expect(result.sourceCopy).toContain(token);
    }
  });

  it("shows the actual changed services and flags methodology differences", () => {
    const current = readReview(banks, { week })!;
    const earlier = readReview(banks, { week: old })!;
    const diff = compareEditions(earlier.edition, current.edition, current.brand, "first")!;
    expect(diff.changedSetup).toBe(true);
    expect(diff.before.verdict).toBe("표현 유지");
    expect(diff.before.firsts).toBe(6);
    expect(diff.after.firsts).toBe(4);
    expect(diff.changes.filter(x => x.changed).map(x => x.row.engine)).toContain("chatgpt");
    expect(compareEditions(current.edition, current.edition, current.brand, "first")).toBeNull();
    expect(compareEditions(earlier.edition, toss.edition, toss.brand, "first")).toBeNull();
  });

  it("tests the selected pair against the omitted answers, for both kinds of claim", () => {
    const { edition, brand } = toss;
    const review = reviewSentence(edition, brand, "first");
    const ids = defaultPair(review)!;
    const sample = comparePair(review, ids)!;
    expect(sample.chosen.map(row => row.engine)).toEqual(["chatgpt", "gemini"]);
    expect(sample).toMatchObject({ hits: 2, remainingHits: 0, overturned: true, unanimousPairs: 1, swapsLost: 8 });
    expect(sample.remaining.map(r => r.first?.name)).toEqual(Array(4).fill("뱅크샐러드"));
    const mixed = comparePair(review, [ids[0], sample.remaining[0].id])!;
    expect(mixed).toMatchObject({ hits: 1, remainingHits: 1, overturned: false });
    const mention = comparePair(reviewSentence(edition, brand, "mention"), ids)!;
    expect(mention).toMatchObject({ hits: 2, remainingHits: 4, overturned: false, unanimousPairs: 15, swapsLost: 0 });
    expect(comparePair(review, [ids[0], ids[0]])).toBeNull();
    expect(comparePair(review, ["wrong", ids[0]])).toBeNull();
  });

  it("partitions every complete pair correctly without assuming a particular service or winner", () => {
    for (const q of raw.map(prepareEdition)) {
      for (const brand of q.brands) for (const claim of ["first", "mention"] as const) {
        const review = reviewSentence(q, brand, claim);
        if (review.hold) {
          expect(defaultPair(review)).toBeNull();
          expect(comparePair(review, [q.rows[0].id, q.rows[1].id])).toBeNull();
          continue;
        }
        const k = claim === "first" ? review.firsts : review.mentions;
        for (const { a, b } of servicePairs(review)) {
          const pair = comparePair(review, [b.id, a.id])!;
          expect(pair.hits + pair.remainingHits).toBe(k);
          expect(pair.unanimousPairs).toBe(k < 2 ? 0 : k * (k - 1) / 2);
          expect(pair.overturned).toBe(pair.hits === 2 && k < review.n);
          expect(new Set([...pair.remaining, ...pair.chosen].map(r => r.id)).size).toBe(review.total);
        }
      }
    }
  });

  it("holds the real incomplete loan response instead of filling it with a ranking", () => {
    const { edition, brand } = readReview(loans, { week })!;
    expect(reviewSentence(edition, brand, "first")).toMatchObject({ hold: true, n: 5, sourceCopy: "" });
  });

  it.each(["missing", "duplicate", "week", "text", "rank", "status", "unknown"] as const)(
    "withholds a correction on %s", problem => {
      const sample: RawQuestion = structuredClone(raw.find(q => q.question.slug === apps && q.week_start === week)!);
      const row = sample.responses[0];
      if (problem === "missing") sample.responses.shift();
      if (problem === "duplicate") sample.responses.push(row);
      if (problem === "week") row.week_start = old;
      if (problem === "text") row.response_text = " ";
      if (problem === "rank") row.entities[1].rank = 1;
      if (problem === "status") row.status = "error";
      if (problem === "unknown") row.model_id = "unknown";
      const result = reviewSentence(prepareEdition(sample), toss.brand, "first");
      expect(result).toMatchObject({ hold: true, sourceCopy: "", suggestion: "" });
      expect(servicePairs(result)).toHaveLength(0);
    });

  it("uses IDs and answer entities only and filters unsafe links", () => {
    const sample: RawQuestion = structuredClone(raw.find(q => q.question.slug === apps && q.week_start === week)!);
    const row = sample.responses[0];
    row.entities[1].role = "context";
    row.entities.push({ id: "another", name: "토스뱅크", slug: "토스뱅크", rank: 2, role: "answer" });
    row.citations = [{ url: "javascript:alert(1)" }, { url: "https://example.org/a" }];
    const result = reviewSentence(prepareEdition(sample), toss.brand, "mention");
    expect(result.mentions).toBe(5);
    expect(result.rows[0].links.map(link => link.host)).toEqual(["example.org"]);
  });

  it("recognizes only scoped wording and rejects quality claims or other assertions", () => {
    const { edition } = toss;
    expect(matchManuscript(edition, "개인 자산관리 앱을 물었더니 AI 여섯 곳 모두 토스를 언급했다.")?.claim).toBe("mention");
    expect(matchManuscript(edition, "개인 자산관리 앱 질문에 AI 6곳 모두 뱅크샐러드를 먼저 언급했다.")?.brand.name).toBe("뱅크샐러드");
    expect(matchManuscript(edition, "토스를 AI가 1위로 추천했다.")).toBeNull();
    expect(matchManuscript(edition, "토스뱅크가 가장 안전하다.")).toBeNull();
  });

  it("round-trips only supported conditions and never silently substitutes a different edition", () => {
    const url = reviewPath({ slug: apps, brand: "토스", week: old, claim: "mention" });
    const params = Object.fromEntries(new URL(url, "https://localhost").searchParams);
    expect(Object.keys(params)).toEqual(["week", "brand", "claim"]);
    expect(readReview(apps, params)?.edition.week).toEqual(old);
    expect(readReview(apps, { week: "1900-01-01" })).toBeNull();
    expect(readReview(apps, { claim: "best" })).toBeNull();
    expect(readReview(apps, { brand: "토스뱅크" })).toBeNull();
    expect(readReview("unknown")).toBeNull();
  });
});
