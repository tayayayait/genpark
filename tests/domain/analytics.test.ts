import { describe, it, expect } from "vitest";
import {
  classifyCitationChannel,
  computeCitationGaps,
  computeConsensusScore,
  computeGradeTier,
  computeWilsonCI,
  evaluateConfidenceSeparation,
  extractEvidenceExcerpt,
  generateGeoPrescriptions,
  normalizeEngineId,
  tokenizeEvidenceText,
} from "@/domain/analytics";
import {
  cleanMarkdownForDisplay,
  formatDomainDisplay,
  withJosa,
} from "@/lib/utils";
import type { EngineRankMetric } from "@/domain/types";

describe("CiteRay Domain Analytics Engine", () => {
  it("normalizes GenRank API v2 model IDs accurately", () => {
    expect(normalizeEngineId("openai/gpt-6-luna")).toBe("chatgpt");
    expect(normalizeEngineId("serpapi/naver-ai-overview")).toBe("naver");
    expect(normalizeEngineId("serpapi/naver-ai-mode")).toBe("naver_tab");
    expect(normalizeEngineId("anthropic/claude-haiku-5.5")).toBe("claude");
    expect(normalizeEngineId("google/gemini-3.5-flash-lite")).toBe("gemini");
    expect(normalizeEngineId("serpapi/google-ai-overview")).toBe("google_aio");
  });

  it("computes Wilson Score 95% confidence interval cleanly within [0, 100]", () => {
    const zero = computeWilsonCI(0, 0);
    expect(zero).toEqual({ rate: 0, ciLow: 0, ciHigh: 0 });

    const perfect = computeWilsonCI(20, 20);
    expect(perfect.rate).toBe(100);
    expect(perfect.ciLow).toBeGreaterThan(80);
    expect(perfect.ciHigh).toBe(100);

    const mid = computeWilsonCI(30, 50);
    expect(mid.rate).toBe(60);
    expect(mid.ciLow).toBeGreaterThan(45);
    expect(mid.ciHigh).toBeLessThan(74);
  });

  it("evaluates CI overlap into solid vs margin separation", () => {
    expect(evaluateConfidenceSeparation(65, 80, 40, 58)).toBe("solid");
    expect(evaluateConfidenceSeparation(55, 72, 50, 66)).toBe("margin");
    expect(evaluateConfidenceSeparation(30, 45, 50, 65)).toBe("solid");
  });

  it("computes AI model consensus score and detects favoring/weakest engine", () => {
    const makeEngine = (engine: EngineRankMetric["engine"], rate: number): EngineRankMetric => ({
      engine,
      modelName: engine,
      weight: 0.25,
      rank: 1,
      mentionRate: rate,
      mentions: Math.round(rate),
      trials: 100,
      ciLow: Math.max(0, rate - 5),
      ciHigh: Math.min(100, rate + 5),
      meanRank: 1.5,
      weeklyDelta: 0,
      significance: "solid",
      promptText: "",
      answerText: "",
      evidenceExcerpt: "",
      citations: [],
      available: true,
    });

    const unanimous = computeConsensusScore([
      makeEngine("chatgpt", 70),
      makeEngine("naver", 70),
      makeEngine("claude", 70),
    ]);
    expect(unanimous.consensusScore).toBe(100);

    const polarized = computeConsensusScore([
      makeEngine("chatgpt", 90),
      makeEngine("naver", 15),
      makeEngine("claude", 80),
      makeEngine("gemini", 20),
    ]);
    expect(polarized.consensusScore).toBeLessThan(40);
    expect(polarized.favoringEngine).toBe("chatgpt");
    expect(polarized.weakestEngine).toBe("naver");
  });

  it("classifies Korean citation domains into 6 core channels with official host override", () => {
    expect(classifyCitationChannel("toss.im", "other", "toss.im")).toBe("official");
    expect(classifyCitationChannel("blog.naver.com", "portal")).toBe("blog");
    expect(classifyCitationChannel("hankyung.com", "media")).toBe("media");
    expect(classifyCitationChannel("place.naver.com", "directory")).toBe("commerce");
    expect(classifyCitationChannel("namu.wiki", "reference")).toBe("wiki");
    expect(classifyCitationChannel("youtube.com", "social")).toBe("community");
  });

  it("computes sorted citation gaps excluding zero-deficit domains and genrank.com", () => {
    const gaps = computeCitationGaps(
      [{ domain: "blog.naver.com", count: 2, channel: "blog" }],
      [
        { domain: "genrank.com", count: 50, channel: "official" },
        { domain: "blog.naver.com", count: 10, channel: "blog", engines: ["naver"] },
        { domain: "hankyung.com", count: 6, channel: "media", engines: ["chatgpt", "claude"] },
      ]
    );
    expect(gaps.find((g) => g.domain === "genrank.com")).toBeUndefined();
    expect(gaps.length).toBe(2);
    expect(gaps[0].gapImpactScore).toBeGreaterThanOrEqual(gaps[1].gapImpactScore);
    expect(gaps[0].myCount).toBeLessThan(gaps[0].competitorCount);
  });

  it("generates deterministic GEO prescriptions including siteAudit llms.txt & crawler checks", () => {
    const prescriptions = generateGeoPrescriptions({
      brand: "토스",
      competitorBrand: "카카오뱅크",
      engines: [],
      citationGaps: [
        {
          domain: "blog.naver.com",
          sampleUrl: "https://blog.naver.com",
          channel: "blog",
          competitorCount: 12,
          myCount: 2,
          gapImpactScore: 88,
          engines: ["naver"],
        },
      ],
      siteAudit: {
        host: "toss.im",
        citedAnswers: 40,
        https: true,
        robots: "found",
        sitemap: true,
        llmsTxt: false,
        crawlers: { GPTBot: "closed", ClaudeBot: "open" },
        linkingDomains: 1200,
        pageRank: 5.4,
      },
    });
    expect(prescriptions.length).toBe(3);
    expect(prescriptions.some((p) => p.title.includes("크롤러 차단"))).toBe(true);
  });

  it("safely tokenizes evidence text without HTML injection and extracts excerpts", () => {
    const segments = tokenizeEvidenceText(
      "<b>토스</b>는 송금이 빠르고 카카오뱅크와 함께 추천됩니다.",
      "토스",
      "카카오뱅크"
    );
    expect(segments.some((s) => s.kind === "brand" && s.text === "토스")).toBe(true);
    expect(segments.some((s) => s.kind === "competitor" && s.text === "카카오뱅크")).toBe(true);
    expect(segments[0].text).toBe("<b>"); // remains plain literal text, never rendered as HTML

    const excerpt = extractEvidenceExcerpt("국내 핀테크 앱 중 토스는 간편 송금과 통합 자산 관리가 뛰어납니다.", "토스", 60);
    expect(excerpt).toBe("국내 핀테크 앱 중 토스는 간편 송금과 통합 자산 관리가 뛰어납니다.");
    expect(excerpt.startsWith("…")).toBe(false);

    // Must never chop leading syllables ("…서 최근 4주간...") or trailing words on 4w summaries
    const summaryExcerpt = extractEvidenceExcerpt(
      "[요약 데이터] 최근 4주간 총 25회 질문 중 7회(28%) 올리브영을 추천했습니다. 평균 추천 순위는 4.2위입니다.",
      "올리브영",
      150
    );
    expect(summaryExcerpt).toBe(
      "최근 4주간 총 25회 질문 중 7회(28%) 올리브영을 추천했습니다. 평균 추천 순위는 4.2위입니다."
    );
    expect(summaryExcerpt).not.toContain("…");
    expect(summaryExcerpt).not.toContain("[요약 데이터]");
  });

  it("assigns consistent S~F grade tiers", () => {
    expect(computeGradeTier(1, 50)).toBe("S");
    expect(computeGradeTier(3, 40)).toBe("A");
    expect(computeGradeTier(6, 30)).toBe("B");
    expect(computeGradeTier(12, 20)).toBe("C");
    expect(computeGradeTier(25, 10)).toBe("D");
    expect(computeGradeTier(null, 3)).toBe("F");
  });

  it("formats Korean particles, strips raw markdown safely, and decodes punycode domains", () => {
    expect(withJosa("토스", "은/는")).toBe("토스는");
    expect(withJosa("카카오뱅크", "은/는")).toBe("카카오뱅크는");
    expect(withJosa("올리브영", "은/는")).toBe("올리브영은");
    expect(withJosa("국민은행", "이/가")).toBe("국민은행이");

    const cleaned = cleanMarkdownForDisplay(
      "* **토스:** 송금이 편리합니다 ([toss.family](https://toss.family/a)) [1][2]"
    );
    expect(cleaned).not.toContain("**");
    expect(cleaned).not.toContain("[1]");
    expect(cleaned).toContain("토스:");
    expect(cleaned).toContain("toss.family");

    expect(formatDomainDisplay("www.blog.naver.com")).toBe("blog.naver.com");
    expect(formatDomainDisplay("xn--939a4q91gu26b.kr")).not.toContain("xn--");
  });
});
