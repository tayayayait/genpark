import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProofLinks } from "@/components/review/ProofEvidence";
import { reviewMetadata } from "@/components/review/ReviewScreen";
import { questionSource, reviewSentence } from "@/domain/review";
import { auditPublication, readPublications } from "@/domain/publication";
import { editions, latestByQuestion, publicationExamples } from "@/infrastructure/genrank/reviews";

describe("proof next to the judgment", () => {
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
