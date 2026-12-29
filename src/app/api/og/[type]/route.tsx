import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  getBrandXRay,
  getLocalRegionsMap,
} from "@/infrastructure/genrank/repository";
import { CHANNEL_META, type AiEngineId } from "@/domain/types";
import { readReview } from "@/infrastructure/genrank/reviews";
import { claims, reviewSentence } from "@/domain/review";
import { initialChoice, readingPlan, readingSources } from "@/domain/reading";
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

// A static TTF keeps next/og independent of system fonts and variable font support.
let cachedKoreanFont: Buffer | undefined;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  const { type } = await context.params;
  cachedKoreanFont ??= await readFile(join(process.cwd(), "src/app/api/og/fonts/NanumGothic-Bold.ttf"));
  const fontFamily = "CiteRayKR";
  const fontOptions = [
    { name: fontFamily, data: cachedKoreanFont, style: "normal" as const, weight: 700 as const },
  ];

  if (type === "review") {
    const { slug, week, brand: target, claim } = Object.fromEntries(request.nextUrl.searchParams);
    const selected = readReview(slug, { week, brand: target, claim });
    if (!selected) return new Response("Review not found", { status: 404 });
    const { edition, brand } = selected;
    const r = reviewSentence(edition, brand, selected.claim);
    const links = readingSources(r.rows);
    const plan = readingPlan(r.rows, links, initialChoice(links));
    return new ImageResponse(
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column",
        backgroundColor: "#f7f6f1", color: "#202521", fontFamily, padding: 65, justifyContent: "space-between" }}>
        <div style={{ display: "flex", fontSize: 30, justifyContent: "space-between", color: "#165c4b" }}>
          <span>CiteRay  /  AI 인용 문장 교정실</span>
          <span>{edition.week} 측정 주</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <span style={{ fontSize: 42 }}>{edition.text}</span>
          {plan.gain > 0 && <span style={{ fontSize: 31, color: "#165c4b" }}>
            인용 글 {plan.chosen.length}편을 고르면 조합에 따라 AI {plan.size}곳 → {plan.size + plan.gain}곳
          </span>}
          <span style={{ fontSize: brand.name.length > 15 ? 44 : 62 }}>{brand.name} · {claims[selected.claim]}</span>
          <span style={{ fontSize: 44, color: r.verdict === "표현 유지" ? "#165c4b" : "#be422c" }}>
            {r.verdict}   /   언급 {r.mentions} / {r.n}건   ·   첫 등장 {r.firsts} / {r.n}건
          </span>
        </div>
        <div style={{ display: "flex", fontSize: 27, paddingTop: 26, borderTop: "2px solid #969c93" }}>
          출처 GenRank.com   ·   응답 {r.total}건 중 {r.n}건 확인
        </div>
      </div>,
      { width: 1200, height: 630, fonts: fontOptions }
    );
  }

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
