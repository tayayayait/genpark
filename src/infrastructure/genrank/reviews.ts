import archive from "../../../data/review-weeks.json";
import { prepareEdition, resolveSelection, type Claim } from "@/domain/review";

// Build from the checked-in, public question archive. This module is server-only.
export const editions = archive.map(prepareEdition);
export const latestByQuestion = Object.fromEntries([...new Set(editions.map(q => q.slug))].map(slug => {
  const latest = editions.filter(q => q.slug === slug).sort((a, b) => b.week.localeCompare(a.week))[0];
  return [slug, { week: latest.week, brands: latest.brands }];
}));

export type ReviewQuery = { week?: string; brand?: string; claim?: string };

export function readReview(slug: string, query: ReviewQuery = {}) {
  if (query.claim !== undefined && query.claim !== "first" && query.claim !== "mention") return null;
  return resolveSelection(editions, slug, { ...query, claim: query.claim as Claim | undefined });
}
