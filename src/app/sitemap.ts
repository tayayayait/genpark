import type { MetadataRoute } from "next";
import { editions } from "@/infrastructure/genrank/reviews";

export default function sitemap(): MetadataRoute.Sitemap {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (host ? `https://${host}` : `http://localhost:${process.env.PORT || 3000}`);
  const paths = new Set(["/", "/explore", "/xray", "/map"]);
  for (const q of editions) {
    paths.add(`/review/${q.slug}`);
    paths.add(`/category/${q.category}`);
    for (const brand of q.brands) paths.add(`/brand/${encodeURIComponent(brand.slug)}`);
  }
  return [...paths].map(path => ({ url: new URL(path, origin).href }));
}
