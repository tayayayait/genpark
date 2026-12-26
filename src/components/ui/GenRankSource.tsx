import { ExternalLink } from "lucide-react";

type SourceProps = {
  page?: "e" | "q" | "c";
  slug?: string | null;
  label?: string;
};

export function GenRankSource({ page, slug, label = "출처 GenRank.com" }: SourceProps) {
  const root = "https://www.genrank.com/ko-kr";
  const href = page && slug ? `${root}/${page}/${encodeURIComponent(slug)}` : root;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-[#0038FF] font-semibold hover:underline"
    >
      {label}
      <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}
