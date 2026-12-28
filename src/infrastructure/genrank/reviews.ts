import { publicationProof, type Publication } from "@/domain/publication";
import archive from "../../../data/review-weeks.json";
import { prepareEdition, resolveSelection, type Claim } from "@/domain/review";

// Build from the checked-in, public question archive. This module is server-only.
export const editions = archive.map(prepareEdition);
export const latestByQuestion = Object.fromEntries([...new Set(editions.map(q => q.slug))].map(slug => {
  const latest = editions.filter(q => q.slug === slug).sort((a, b) => b.week.localeCompare(a.week))[0];
  return [slug, latest];
}));

// Examples are replayed from public measurements, never inserted into local records.
export const publicationExamples = [
  { slug: "personal-finance-apps-ko", week: "2026-12-27", wording: "original", label: "모두가 먼저 언급했을까?" },
  { slug: "financial-banks-best-general-3", week: "2026-12-20", wording: "dated", label: "지난주 기사를 고쳐야 할까?" },
].flatMap<Publication>(({ slug, week, wording, label }) => {
  const edition = editions.find(q => q.slug === slug && q.week === week);
  if (!edition?.brands[0]) return [];
  const proof = publicationProof(edition, edition.brands[0], "first", wording === "original" ? "original" : "dated");
  return proof ? [{ ...proof, id: slug, label, created: Date.parse(week) }] : [];
});

export type ReviewQuery = { week?: string; brand?: string; claim?: string };

export function readReview(slug: string, query: ReviewQuery = {}) {
  if (query.claim !== undefined && query.claim !== "first" && query.claim !== "mention") return null;
  return resolveSelection(editions, slug, { ...query, claim: query.claim as Claim | undefined });
}
