import { createElement } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProofLinks } from "@/components/review/ProofEvidence";
import { SourceTrail } from "@/components/review/SourceCheck";
import { reviewMetadata } from "@/components/review/ReviewScreen";
import { questionSource, reviewSentence } from "@/domain/review";
import { auditPublication, readPublications } from "@/domain/publication";
import { editions, latestByQuestion, publicationExamples } from "@/infrastructure/genrank/reviews";

describe("proof next to the judgment", () => {
  it("keeps complete API paths searchable in hydratable HTML", () => {
    for (const edition of editions) {
      const brand = edition.brands[0];
      const html = renderToString(createElement(SourceTrail, {
        edition, brand, claim: "first", result: reviewSentence(edition, brand, "first"),
        inspect: () => {}, run: () => {},
      }));
      expect(html).toContain("GET https://www.genrank.com/api/v2/questions/" + edition.slug + "/results?language=ko");
      expect(html).toContain("GET /api/review/latest?slug=" + edition.slug);
    }
  });
  it("ties the shared reading example to the public week without any local reading choices", () => {
    const page = reviewMetadata("financial-banks-best-general-3", { week: "2026-12-20" }, true);
    expect(page.description).toContain("3곳에서 5곳");
    const image = JSON.stringify(page.openGraph?.images);
    expect(image).toContain("2026-12-20");
    expect(image).not.toMatch(/reading|selected|checked|label/);
  });
  it("binds the displayed week, question, version and brand to the same copied evidence", () => {
    for (const edition of editions) {
      const brand = edition.brands[0];
      const html = renderToStaticMarkup(createElement(ProofLinks, { edition, brand }));
      const { sourceCopy, hold } = reviewSentence(edition, brand, "first");
      for (const marker of [edition.week, "v" + edition.version, questionSource(edition.slug), "/e/" + encodeURIComponent(brand.slug)]) {
        expect(html).toContain(marker);
        if (!hold) expect(sourceCopy).toContain(marker);
      }
      if (hold) expect(sourceCopy).toBe("");
    }
  });
  it("generates real, distinct share metadata per archived question and week", () => {
    const entries = editions.map(q => reviewMetadata(q.slug, { week: q.week }));
    for (const list of [entries.map(e => e.title), entries.map(e => e.description), entries.map(e => JSON.stringify(e.openGraph?.images))]) {
      expect(new Set(list).size).toBe(entries.length);
    }
  });
  it("replays both public examples without inserting user records", () => {
    const samples = readPublications(publicationExamples);
    expect(samples).toHaveLength(2);
    const outcomes = samples.map(p => auditPublication(p, latestByQuestion[p.snapshot.question.slug]));
    expect(outcomes[0]).toMatchObject({ status: "correct", before: { firsts: 2 } });
    expect(outcomes[1]).toMatchObject({ status: "hold", before: { firsts: 6 }, after: { firsts: 4 } });
  });
});
