import { afterEach, describe, expect, it, vi } from "vitest";
import { deskReview } from "@/domain/desk-review";
import { comparePair, defaultPair, type Selection } from "@/domain/review";
import { fetchReview } from "@/components/review/useReviewSources";
import { editions, readReview } from "@/infrastructure/genrank/reviews";
import archive from "../../data/review-weeks.json";

const slug = "financial-banks-best-general-3";
const week = "2026-12-20";
const saved = readReview(slug, { week })!;
const selection: Selection = { slug, week, claim: "first", brand: saved.brand.slug };
const now = readReview(slug)!.edition;
const data = archive.find(a => a.question.slug === slug && a.week_start === now.week)!;

describe("the same verified source drives the editor, experiments and copy", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("requests only the question slug, switches verdict, pair matches and copied text together", async () => {
    const api = vi.fn().mockResolvedValue(Response.json({ ok: true, data, source: "api", checkedAt: 1000 }));
    vi.stubGlobal("fetch", api);
    const response = await fetchReview(slug, now.week, new AbortController().signal);
    expect(api.mock.calls[0][0]).toBe("/api/review/latest?slug=" + slug);
    expect(response.status).toBe("ready");
    if (response.status !== "ready") throw Error("missing live question");
    const old = deskReview(editions, selection);
    const live = deskReview(editions, selection, response.current);
    expect(old.result.firsts).toBe(6);
    expect(live.result.firsts).toBe(4);
    expect(old.result.verdict).toBe("표현 유지");
    expect(live.result.verdict).toBe("수정 필요");
    expect(live.result.sourceCopy).toContain(now.week);
    expect(live.result.sourceCopy).toContain("4/6");
    expect(live.reproducible).toBe(true);
    expect(comparePair(live.result, defaultPair(live.result)!)?.unanimousPairs).toBe(6);
    expect(deskReview(editions, selection, response.current, { brandId: saved.brand.id, claim: "mention" }).result.verdict).toBe("표현 유지");
  });

  it("never presents a future or revised live result as an archived link", () => {
    const fresh = { ...now, week: "2027-01-03" };
    const revised = structuredClone(now);
    revised.rows[0].text += " revision";
    for (const copy of [fresh, revised]) {
      const check = deskReview(editions, selection, copy);
      expect(check.live).toBe(true);
      expect(check.reproducible).toBe(false);
      expect(check.result.sourceCopy).toContain(copy.week);
    }
  });

  it("does not substitute a different question or brand or regress to old API data", () => {
    for (const source of [saved.edition, { ...now, brands: [] }, { ...now, slug: "elsewhere" }]) {
      expect(deskReview(editions, selection, source)).toMatchObject({ live: false, result: { firsts: 6 } });
    }
  });

  it.each([[204, "empty"], [429, "quota"], [504, "timeout"], [503, "offline"]] as const)(
    "classifies HTTP %s while keeping the original evidence available", async (status, reason) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(status === 204 ? null :
        JSON.stringify({ ok: false, reason }), { status })));
      expect(await fetchReview(slug, week, new AbortController().signal)).toEqual({ status: "error", reason });
      expect(deskReview(editions, selection).selection).toEqual(selection);
    });
});
