import { ReviewScreen, reviewMetadata } from "@/components/review/ReviewScreen";
import { reviewTopics } from "@/domain/review";

const slug = reviewTopics[0].slug;
export const metadata = reviewMetadata(slug, {}, true);

export default function HomePage() {
  return <ReviewScreen slug={slug} />;
}
