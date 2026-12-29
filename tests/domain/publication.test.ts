import { describe, expect, it } from "vitest";
import { auditPublication, publicationProof, readPublications, type Publication, type Wording } from "@/domain/publication";
import { prepareEdition, type Claim } from "@/domain/review";
import { readReview } from "@/infrastructure/genrank/reviews";
import { initialChoice, readingSources } from "@/domain/reading";

const apps = readReview("personal-finance-apps-ko")!;
const banks = readReview("financial-banks-best-general-3")!;
const earlier = readReview(banks.edition.slug, { week: "2026-12-20" })!;

function issue(selected = apps, wording: Wording = "dated", claim: Claim = "first"): Publication {
  const proof = publicationProof(selected.edition, selected.brand, claim, wording)!;
  return { ...proof, id: "issue-1", created: 1000, label: "주간지 12호" };
}

describe("published newsletter corrections", () => {
  it("keeps reading progress with its original week and safely restores older records", () => {
    const original = issue(earlier);
    const before = auditPublication(original, banks.edition).before;
    const choice = initialChoice(readingSources(before.rows));
    const reading = { ...choice, checked: [choice.selected[1]] };
    const [saved] = readPublications(JSON.parse(JSON.stringify([{ ...original, reading }])));
    expect(saved.reading).toEqual(reading);
    expect(saved.snapshot.week_start).toBe("2026-12-20");
    expect(readPublications([original])[0]).not.toHaveProperty("reading");
    const [recovered] = readPublications([{ ...original, reading: { ...reading, checked: ["https://untrusted.invalid/"] } }]);
    expect(recovered).not.toHaveProperty("reading");
    expect(recovered.sentence).toEqual(original.sentence);
  });
  it("restores only validated evidence and local issue fields", () => {
    const original = issue();
    const values = readPublications([null, { ...original, snapshot: {} }, { ...original, brandId: "unknown" },
      { ...original, wording: "other" }, { ...original, sentence: "tampered" }, { ...original, draft: "private" }, original]);
    expect(values).toHaveLength(1);
    expect(values[0]).not.toHaveProperty("draft");
    expect(values[0].sentence).toContain("2건에서");
    expect(auditPublication(values[0], apps.edition).status).toBe("keep");
  });
  it("never stores a firm statement from incomplete rows", () => {
    const q = readReview("financial-loans-transactional-general")!;
    expect(publicationProof(q.edition, q.brand, "first", "dated")).toBeNull();
  });
  it("corrects an unqualified all-six claim using the original week's evidence", () => {
    const item = issue(apps, "original");
    for (const current of [apps.edition, undefined]) {
      const r = auditPublication(item, current);
      expect(r.status).toBe("correct");
      expect(r.notice).toContain("2/6");
      expect(r.notice).toContain("/q/" + apps.edition.slug);
      expect(r.before.exceptions).toHaveLength(4);
      expect(auditPublication({ ...item, handled: r.fingerprint }, current).resolved).toBe(true);
    }
    expect(auditPublication(issue(apps, "original", "mention"), apps.edition).status).toBe("keep");
  });
  it("shows an independent result, never a trend, across different measurement methods", () => {
    const r = auditPublication(issue(earlier), banks.edition);
    expect(r.status).toBe("hold");
    expect(r.before.firsts).toBe(6);
    expect(r.after?.firsts).toBe(4);
    expect(r.notice).toContain("직접 비교할 수 없습니다");
    expect(r.changed.some(c => c.old?.rank !== c.row.rank)).toBe(true);
  });
  it("distinguishes a revised same-week fact from a new-week update; old proof stays frozen", () => {
    const item = issue(earlier);
    const newer = { ...banks.edition, version: earlier.edition.version };
    const later = auditPublication(item, newer);
    expect(later.status).toBe("update");
    expect(later.notice).toContain("4/6");
    const revised = auditPublication({ ...item, handled: later.fingerprint }, { ...newer, week: earlier.edition.week });
    expect(revised.status).toBe("correct");
    expect(revised.resolved).toBe(false);
    expect(prepareEdition(item.snapshot).week).toBe(earlier.edition.week);
    expect(auditPublication(issue(earlier, "dated", "mention"), newer).status).toBe("keep");
  });
  it("will not send a correction for another brand, old week, unknown order or another question", () => {
    const missing = structuredClone(banks.edition);
    missing.rows[0].issue = "미확인";
    for (const data of [apps.edition, earlier.edition, undefined, missing, { ...banks.edition, brands: [] }]) {
      expect(auditPublication(issue(banks), data)).toMatchObject({ status: "hold", notice: "" });
    }
  });
});
