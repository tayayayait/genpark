import { notFound } from "next/navigation";
import { ReviewIndex, indexMetadata } from "@/components/review/ReviewIndex";

type Props = { params: Promise<{ slug: string }> };

// Next can provide a percent-encoded dynamic segment on a direct request.
async function brandSlug(params: Props["params"]) {
  const { slug } = await params;
  try {
    return decodeURIComponent(slug);
  } catch {
    notFound();
  }
}

export async function generateMetadata({ params }: Props) {
  return indexMetadata("brand", await brandSlug(params));
}

export default async function Page({ params }: Props) {
  return <ReviewIndex group="brand" slug={await brandSlug(params)} />;
}
