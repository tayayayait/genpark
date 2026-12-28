import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { syncReviews } from "../../scripts/review-archive.mjs";
import { editions, readReview } from "@/infrastructure/genrank/reviews";
import { reviewPath, reviewSentence, reviewTopics } from "@/domain/review";
import BrandPage, { generateMetadata } from "@/app/brand/[slug]/page";
import { indexEntries } from "@/components/review/ReviewIndex";
import archive from "../../data/review-weeks.json";

describe("archived review data", () => {
  it.each(["토스", encodeURIComponent("토스")])("resolves the Korean brand segment %s on direct visits", async slug => {
    const params = Promise.resolve({ slug });
    expect((await BrandPage({ params })).props.slug).toBe("토스");
    expect((await generateMetadata({ params })).title).toBe("토스 언급 원문과 주간 기록");
  });

  it("restores every published brand and week without crossing cohorts", () => {
    for (const edition of editions) {
      const { slug, week, category } = edition;
      expect(indexEntries("category", category).some(entry => entry.q === edition)).toBe(true);
      for (const brand of edition.brands) {
        expect(indexEntries("brand", brand.slug).some(entry => entry.q === edition)).toBe(true);
        const path = reviewPath({ brand: brand.slug, week, slug, claim: "first" });
        const params = Object.fromEntries(new URL(path, "https://localhost").searchParams);
        const result = readReview(slug, params)!;
        expect(result.brand.id).toBe(brand.id);
        expect(result.edition.week).toBe(week);
        const review = reviewSentence(edition, brand, "first");
        expect(review.n).toBeGreaterThanOrEqual(review.mentions);
        expect(review.mentions).toBeGreaterThanOrEqual(review.firsts);
        if (!review.hold) expect(review.sourceCopy).toContain(review.suggestion);
      }
    }
  });

  it("does not change the saved edition on failure or re-fetch a completed review", async () => {
    const root = mkdtempSync(join(tmpdir(), "citeray-reviews-"));
    try {
      const data = join(root, "data");
      const snapshot = join(data, "live-snapshot.json");
      const saved = join(data, "review-weeks.json");
      mkdirSync(data);
      mkdirSync(join(root, "src/domain"), { recursive: true });
      writeFileSync(join(root, "src/domain/review-topics.json"), JSON.stringify(reviewTopics));
      const previous = archive.filter(q => q.week_start === "2026-12-20");
      writeFileSync(snapshot, JSON.stringify({ questionResults: Object.fromEntries(previous.map(q => [q.question.slug, q])) }));
      writeFileSync(saved, JSON.stringify(previous));
      const run = "2026-12-27";
      const complete = archive.filter(q => q.week_start === run);
      const result = (endpoint: string) => complete.find(q => endpoint.includes(q.question.slug))!;
      const broken = async (endpoint: string) => {
        const q = result(endpoint);
        return q.question.slug === complete.at(-1)?.question.slug ? { ...q, responses: [] } : q;
      };
      await expect(syncReviews(root, run, snapshot, broken)).rejects.toThrow("Incomplete review");
      expect(readFileSync(saved, "utf8")).toBe(JSON.stringify(previous));
      await syncReviews(root, run, snapshot, result);
      const updated = readFileSync(saved, "utf8");
      expect(JSON.parse(updated)).toHaveLength(6);
      expect(JSON.parse(updated).slice(0, 3)).toEqual(previous);
      await syncReviews(root, run, snapshot, () => { throw new Error("Redundant request"); });
      expect(readFileSync(saved, "utf8")).toBe(updated);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
