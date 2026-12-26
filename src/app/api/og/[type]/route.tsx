import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import fs from "node:fs";
import {
  getBrandXRay,
  getLocalRegionsMap,
} from "@/infrastructure/genrank/repository";
import { CHANNEL_META, type AiEngineId } from "@/domain/types";
import { sanitizeSearchQuery } from "@/lib/utils";

export const runtime = "nodejs";

const OG_ENGINE_LABEL: Record<AiEngineId, string> = {
  chatgpt: "ChatGPT",
  naver: "네이버 AI 브리핑",
  claude: "Claude",
  gemini: "Gemini",
  google_aio: "구글 AI 요약",
  naver_tab: "네이버 AI 탭",
};

const OG_ENGINE_COLOR: Record<AiEngineId, string> = {
  chatgpt: "#059669",
  naver: "#16A34A",
  claude: "#FF4D00",
  gemini: "#0038FF",
  google_aio: "#0284C7",
  naver_tab: "#15803D",
};

let cachedKoreanFont: ArrayBuffer | null = null;

async function loadKoreanFont(): Promise<ArrayBuffer | null> {
  if (cachedKoreanFont) return cachedKoreanFont;

  const localCandidates = [
    "C:\\Windows\\Fonts\\malgunbd.ttf",
    "C:\\Windows\\Fonts\\malgun.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
  ];
  for (const fp of localCandidates) {
    try {
      if (fs.existsSync(fp)) {
        const buf = fs.readFileSync(fp);
        cachedKoreanFont = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        return cachedKoreanFont;
      }
    } catch {
      // try next candidate
    }
  }

  try {
    const res = await fetch(
      "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf",
      { signal: AbortSignal.timeout(4500) }
    );
    if (res.ok) {
      cachedKoreanFont = await res.arrayBuffer();
      return cachedKoreanFont;
    }
  } catch {
    // fallback sans
  }
  return null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  const { type } = await context.params;
  const fontData = await loadKoreanFont();
  const fontFamily = fontData ? "CiteRayKR" : "sans-serif";
  const fontOptions = fontData
    ? [{ name: "CiteRayKR", data: fontData, style: "normal" as const, weight: 700 as const }]
    : undefined;

  if (type === "region") {
    const region = request.nextUrl.searchParams.get("region") || "seoul-gangnam";
    const industry = request.nextUrl.searchParams.get("industry") || "services-health-dental";
    const mapData = await getLocalRegionsMap(industry, region);
    const r = mapData.selectedRegion;
    const gptLabel = r.hasLiveDetail ? r.chatgptTop1 : "측정 결과 없음";
    const naverLabel = r.hasLiveDetail ? r.naverTop1 : "측정 결과 없음";

    return new ImageResponse(
      (
        <div
          style={{
            width: "1200px",
            height: "630px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "48px",
            backgroundColor: "#FAF9F6",
            color: "#111111",
            fontFamily,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: "28px", fontWeight: 700 }}>
              <span style={{ color: "#111111" }}>CiteRay</span>
              <span
                style={{
                  display: "flex",
                  padding: "4px 14px",
                  borderRadius: "999px",
                  backgroundColor: "#FFF0EA",
                  color: "#FF4D00",
                  fontSize: "18px",
                }}
              >
                전국 75개 지역 AI 지도
              </span>
            </div>
            <div style={{ display: "flex", fontSize: "18px", color: "#52525B" }}>
              {`${mapData.edition} 기준 · GenRank.com`}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <span style={{ fontSize: "50px", fontWeight: 700, color: "#111111" }}>
                {`${r.shortName} ${r.industryName}`}
              </span>
              <span
                style={{
                  display: "flex",
                  fontSize: "20px",
                  padding: "6px 18px",
                  borderRadius: "999px",
                  backgroundColor: r.isDisputed ? "#FFD400" : "#EDF1FF",
                  color: r.isDisputed ? "#111111" : "#0038FF",
                }}
              >
                {r.hasLiveDetail
                  ? r.isDisputed
                    ? `AI 1위 충돌 (${r.disputeScore}/100)`
                    : "AI 1위 일치"
                  : "상세 결과 없음"}
              </span>
            </div>

            <div style={{ display: "flex", gap: "24px" }}>
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  padding: "32px",
                  borderRadius: "20px",
                  backgroundColor: "#FFFFFF",
                  border: "3px solid #0038FF",
                }}
              >
                <span style={{ fontSize: "20px", color: "#0038FF" }}>ChatGPT 추천 1위</span>
                <span style={{ fontSize: "38px", fontWeight: 700, color: "#111111" }}>
                  {gptLabel}
                </span>
              </div>

              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  padding: "32px",
                  borderRadius: "20px",
                  backgroundColor: "#FFFFFF",
                  border: "3px solid #FF4D00",
                }}
              >
                <span style={{ fontSize: "20px", color: "#FF4D00" }}>네이버 AI 추천 1위</span>
                <span style={{ fontSize: "38px", fontWeight: 700, color: "#111111" }}>
                  {naverLabel}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "18px", color: "#52525B" }}>
            <span>데이터 출처: GenRank.com API v2</span>
            <span style={{ color: "#0038FF" }}>우리 동네 AI 추천 지도 보기 →</span>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
        fonts: fontOptions,
        headers: { "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400" },
      }
    );
  }

  // Default: Brand X-Ray Report Card (Light Chrome + Cobalt + Orange + Yellow)
  const brand = sanitizeSearchQuery(request.nextUrl.searchParams.get("brand") || "토스") || "토스";
  const xray = await getBrandXRay(brand);
  if (!xray) {
    return Response.json({ error: "브랜드 분석 결과를 찾을 수 없습니다." }, { status: 404 });
  }
  const topEngines = xray.engines.filter((engine) => engine.available).slice(0, 4);

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "48px",
          backgroundColor: "#FAF9F6",
          color: "#111111",
          fontFamily,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: "28px", fontWeight: 700 }}>
            <span style={{ color: "#111111" }}>CiteRay</span>
            <span
              style={{
                display: "flex",
                padding: "4px 14px",
                borderRadius: "999px",
                backgroundColor: "#EDF1FF",
                color: "#0038FF",
                fontSize: "18px",
              }}
            >
              AI 추천 분석 리포트
            </span>
          </div>
          <div style={{ display: "flex", fontSize: "18px", color: "#52525B" }}>
            {`${xray.edition} 기준 · GenRank.com`}
          </div>
        </div>

        <div style={{ display: "flex", gap: "28px", alignItems: "stretch" }}>
          <div
            style={{
              width: "460px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              padding: "32px",
              borderRadius: "22px",
              backgroundColor: "#FFFFFF",
              border: "3px solid #0038FF",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "20px", color: "#0038FF" }}>
                {xray.categoryName}
              </span>
              <span
                style={{
                  width: "78px",
                  height: "78px",
                  borderRadius: "18px",
                  backgroundColor: "#FF4D00",
                  color: "#FFFFFF",
                  fontSize: "44px",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {xray.summary.grade}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "52px", fontWeight: 700, color: "#111111" }}>
                {xray.brand.slice(0, 14)}
              </span>
              <span style={{ fontSize: "22px", color: "#0038FF" }}>
                {`의견 일치도 ${xray.summary.consensusScore}/100 · 평균 ${xray.summary.avgMentionRate}%`}
              </span>
              <span style={{ fontSize: "18px", color: "#52525B" }}>
                {xray.summary.uniqueDomainCount ? `주요 참고 채널: ${CHANNEL_META[xray.summary.topChannel].label}` : "인용 출처 정보 없음"}
              </span>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: "18px",
              padding: "30px",
              borderRadius: "22px",
              backgroundColor: "#FFFFFF",
              border: "2px solid #D4D8E2",
            }}
          >
            <span style={{ fontSize: "20px", color: "#52525B" }}>AI 서비스별 4주 추천률</span>
            {topEngines.map((eng) => {
              const rateLabel = `${eng.rank ? `${eng.rank}위 · ` : ""}${eng.mentionRate}%`;
              const barColor = OG_ENGINE_COLOR[eng.engine];
              return (
                <div key={eng.engine} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "20px" }}>
                    <span style={{ color: "#111111" }}>{OG_ENGINE_LABEL[eng.engine]}</span>
                    <span style={{ color: barColor, fontWeight: 700 }}>{rateLabel}</span>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      height: "14px",
                      borderRadius: "999px",
                      backgroundColor: "#ECEEF4",
                      display: "flex",
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(4, Math.min(100, eng.mentionRate))}%`,
                        height: "14px",
                        borderRadius: "999px",
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "18px", color: "#52525B" }}>
          <span>데이터 출처: GenRank.com API v2</span>
          <span style={{ color: "#FF4D00" }}>CiteRay에서 추천 근거 자세히 보기 →</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fontOptions,
      headers: { "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400" },
    }
  );
}
