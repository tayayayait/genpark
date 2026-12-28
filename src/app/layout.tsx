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
    default: "CiteRay — AI 인용 문장 교정실",
    template: "%s | CiteRay",
  },
  description: "뉴스레터 발행 전, AI가 브랜드를 언급한 순서를 실제 응답과 대조해 원고를 고치고 출처와 함께 복사하세요.",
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
