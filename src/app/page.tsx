import { ReviewScreen, reviewMetadata } from "@/components/review/ReviewScreen";
const slug = "financial-banks-best-general-3";
const example = { week: "2026-12-20", claim: "first" };
export const metadata = reviewMetadata(slug, example, true);

export default function HomePage() {
  return <ReviewScreen slug={slug} query={example} />;
}
