import { ReviewIndex, indexMetadata } from "@/components/review/ReviewIndex";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  return indexMetadata("category", (await params).slug);
}

export default async function Page({ params }: Props) {
  return <ReviewIndex group="category" slug={(await params).slug} />;
}
