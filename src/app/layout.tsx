import type { Metadata } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { FontStyles } from "@/components/layout/FontStyles";
import { getQuotaStatus } from "@/infrastructure/genrank/repository";
import "./globals.css";

const deploymentHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (deploymentHost ? `https://${deploymentHost}` : `http://localhost:${process.env.PORT || 3000}`);

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CiteRay — AI는 왜 그 브랜드를 1위로 추천할까?",
    template: "%s | CiteRay",
  },
  description:
    "ChatGPT, 네이버 AI, Claude, Gemini가 어떤 브랜드를 왜 추천하는지 실제 답변 근거와 참고 출처, 전국 75개 지역 추천 순위까지 한눈에 확인하는 AI 추천 분석 서비스 (Powered by GenRank.com API v2)",
  openGraph: {
    title: "CiteRay — AI 추천 분석 & 출처 추적",
    description:
      "ChatGPT와 네이버 AI는 왜 다른 브랜드를 추천할까? AI가 인용한 사이트를 확인하고 우리 동네 추천 결과를 비교하세요.",
    type: "website",
    locale: "ko_KR",
    images: [{ url: "/api/og/brand?brand=%ED%86%A0%EC%8A%A4&v=2", width: 1200, height: 630 }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const quota = getQuotaStatus();

  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <FontStyles />
      </head>
      <body className="antialiased">
        <NuqsAdapter>
          <AppShell quota={quota}>{children}</AppShell>
          <Toaster
            position="top-center"
            offset={{ top: 76 }}
            theme="light"
            visibleToasts={3}
            toastOptions={{
              style: {
                background: "#FFFFFF",
                border: "1.5px solid #D4D8E2",
                color: "#111111",
                boxShadow: "0 12px 28px -10px rgba(17,17,17,0.18)",
                borderRadius: "12px",
                fontWeight: 600,
              },
            }}
          />
        </NuqsAdapter>
      </body>
    </html>
  );
}
