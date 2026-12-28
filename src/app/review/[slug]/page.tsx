import { ReviewScreen, reviewMetadata } from "@/components/review/ReviewScreen";
import type { ReviewQuery } from "@/infrastructure/genrank/reviews";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<ReviewQuery> };

export async function generateMetadata({ params, searchParams }: Props) {
  return reviewMetadata((await params).slug, await searchParams);
}

export default async function ReviewPage({ params, searchParams }: Props) {
  return <ReviewScreen slug={(await params).slug} query={await searchParams} />;
}
