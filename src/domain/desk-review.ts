import { compareSources } from "./review-source";
import { resolveSelection, reviewSentence, type Edition, type Selection } from "./review";

export function deskReview(editions: Edition[], initial: Selection, incoming?: Edition, changes?: { brandId: string; claim: Selection["claim"] }) {
  const archive = resolveSelection(editions, initial.slug, initial)!;
  const current = incoming?.slug === initial.slug && incoming.week >= archive.choices[0].week ? incoming : undefined;
  const target = current?.brands.find(b => b.id === (changes?.brandId ?? archive.brand.id));
  const live = !!(current && target);
  const edition = live ? current : archive.edition;
  const brand = live ? target : archive.brand;
  const claim = live && changes ? changes.claim : archive.claim;
  const result = reviewSentence(edition, brand, claim);
  const selection = { slug: edition.slug, week: edition.week, brand: brand.slug, claim };
  const saved = live ? resolveSelection(editions, edition.slug, selection) : archive;
  const comparison = saved && live && compareSources(saved.edition, edition,
    reviewSentence(saved.edition, saved.brand, claim), result);
  const reproducible = !live || !!(comparison && !comparison.differentSetup && !comparison.count && saved?.brand.id === brand.id);
  return { archive, edition, brand, claim, result, selection, live, reproducible };
}
