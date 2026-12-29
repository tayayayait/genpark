import { describe, expect, it } from "vitest";
import { editions } from "@/infrastructure/genrank/reviews";
import { prepareEdition, reviewSentence } from "@/domain/review";
import { bestSources, coverage, initialChoice, readChoice, readingNote, readingPlan, readingSources } from "@/domain/reading";
import raw from "../../data/review-weeks.json";

const bank = editions.find(q => q.topic === "모임통장" && q.week === "2026-12-20")!;
const rowsFor = (edition: typeof bank) => reviewSentence(edition, edition.brands[0], "first").rows;
const rows = rowsFor(bank);
const sources = readingSources(rows);
const initial = initialChoice(sources);

describe("reading list", () => {
  it.each([
    ["개인 자산관리 앱", "20", 33, [2,3,4]], ["개인 자산관리 앱", "27", 26, [2,3,4]],
    ["모임통장", "20", 24, [3,5,6]], ["모임통장", "27", 29, [2,3,4]],
    ["신용대출 금리", "20", 22, [1,2,3]], ["신용대출 금리", "27", 27, [1,2,3]],
  ] as const)("finds the best 1–3 links for %s, Dec %s", (topic, day, unique, expected) => {
    const rows = rowsFor(editions.find(e => e.topic === topic && e.week.endsWith(day))!);
    const sources = readingSources(rows);
    expect(sources).toHaveLength(unique);
    expect([1,2,3].map(limit => {
      const best = bestSources(sources, { ...initialChoice(sources), limit });
      expect(best.length).toBeLessThanOrEqual(limit);
      return rows.filter((_, i) => coverage(best) & (1 << i)).length;
    })).toEqual(expected);
  });
  it("shows 3→5 with two new services, then the outstanding answer, without implicitly reviewing links", () => {
    const before = readingPlan(rows, sources, initial);
    expect(before.size).toBe(3);
    expect(before.gain).toBe(2);
    expect(before.added.map(r => r.engine).sort()).toEqual(["naver", "naver_tab"]);
    const after = readingPlan(rows, sources, { ...initial, selected: before.best.map(s => s.url) });
    expect(after.remaining.map(r => r.engine)).toEqual(["chatgpt"]);
    expect(after.extra?.host).toBe("kakaobank.com");
    const note = readingNote(bank, after, []);
    for (const text of ["5/6", "직접 검토 0/2", "ChatGPT", "2026-12-20", "v7.2", "genrank.com/ko-kr/q/"]) expect(note).toContain(text);
  });
  it("respects fixed choices, excluded links and an empty pool", () => {
    const [one, two] = initial.selected;
    const plan = bestSources(sources, { ...initial, pinned: [two], excluded: [one] });
    expect(plan.map(s => s.url)).toContain(two);
    expect(plan.map(s => s.url)).not.toContain(one);
    expect(bestSources([], initial)).toEqual([]);
    expect(bestSources(sources, { ...initial, excluded: sources.map(s => s.url) })).toEqual([]);
  });
  it("beats a greedy first choice and does not fill extra slots with redundant links", () => {
    const pool = [15, 19, 44].map((mask, i) => ({...sources[i], mask}));
    expect(coverage(bestSources(pool, initial))).toBe(63);
    expect(bestSources(pool, { ...initial, limit: 3 })).toHaveLength(2);
  });
  it("recomputes from changed citations only, keeps query IDs distinct and drops unsafe URLs", () => {
    const question = structuredClone(raw[0]);
    for (const r of question.responses) r.citations = [];
    const first = "https://example.org/?idx=1";
    question.responses[0].citations = [first,first,first+"2","javascript:bad","https://user@example.org"].map(url => ({url, title: "title"}));
    const rows = rowsFor(prepareEdition(question));
    const pool = readingSources(rows);
    expect(pool.map(s=>s.url)).toEqual([first, first+"2"]);
    expect(readingPlan(rows,pool,initialChoice(pool)).size).toBe(1);
    expect(readingPlan(rows,pool,initialChoice(pool)).remaining).toHaveLength(5);
  });
  it("rejects untrusted, duplicate, impossible and outdated saved entries", () => {
    expect(readChoice(initial, sources)).toEqual(initial);
    for (const patch of [{limit: 4}, {limit: 1}, {selected: [initial.selected[0], initial.selected[0]]},
      {selected: ["javascript:bad"]}, {excluded: initial.selected}, {pinned: [sources[5].url]}, {checked: null}]) {
      expect(readChoice({...initial, ...patch}, sources)).toBeNull();
    }
    expect(readChoice(initial, [])).toBeNull();
  });
});
