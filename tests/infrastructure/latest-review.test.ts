import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import archive from "../../data/review-weeks.json";
import { prepareEdition, reviewSentence } from "@/domain/review";
import { compareSources, parseReviewSource, readSourceResult } from "@/domain/review-source";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceStatus } from "@/components/review/SourceCheck";
import { GET } from "@/app/api/review/latest/route";
import * as quota from "@/infrastructure/genrank/quota-guard";
import { readFileSync } from "node:fs";
import { fetchReview } from "@/components/review/useReviewSources";

const slug = "personal-finance-apps-ko";
const sample = archive.find(q => q.question.slug === slug && q.week_start === "2026-12-27")!;
const query = "slug=" + slug;
const request = (params = query) => GET(new Request("http://localhost/api/review/latest?" + params));

describe("source verification", () => {
  it("recomputes all archived results with the same rules and no key-order or row-order differences", () => {
    for (const raw of archive) {
      const parsed = parseReviewSource({ ...raw, responses: [...raw.responses].reverse() }, raw.question.slug);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) throw Error("invalid fixture");
      const prior = prepareEdition(raw);
      const current = prepareEdition(parsed.data);
      const left = reviewSentence(prior, prior.brands[0], "first");
      const right = reviewSentence(current, prior.brands[0], "first");
      expect(compareSources(prior, current, left, right)).toMatchObject({ count: 0, differentSetup: false });
      expect(right.suggestion).toEqual(left.suggestion);
    }
  });

  it("detects revised text or citations even when the brand's count does not change", () => {
    const raw = structuredClone(sample);
    raw.responses[0].response_text += "추가 내용";
    raw.responses[1].citations.push({ title: "출처", url: "https://example.org/source" });
    raw.methodology_version = "8.0";
    const a = prepareEdition(sample);
    const b = prepareEdition(raw);
    const left = reviewSentence(a, a.brands[0], "first");
    const right = reviewSentence(b, a.brands[0], "first");
    expect(left.firsts).toBe(right.firsts);
    expect(compareSources(a, b, left, right)).toMatchObject({ count: 2, differentSetup: true });
  });

  it("refuses missing, mixed, duplicate or foreign rows, even for otherwise valid dates", () => {
    const { models, responses } = sample;
    for (const patch of [
      { partial: true }, { meta: { week_start: "2026-12-20" } }, { week_start: "2026-02-30" },
      { question: { ...sample.question, slug: "another" } }, { models: models.slice(1), responses: responses.slice(1) },
      { responses: [...responses.slice(1), responses[1]] }, { models: [...models.slice(1), models[1]] },
      ...[{ status: "error" }, { measured_at: "never" }, { entities: [{}] }, { week_start: "2026-12-20" },
        { citations: [null] }].map(bad => ({ responses: [{ ...responses[0], ...bad }, ...responses.slice(1)] })),
    ]) expect(parseReviewSource({ ...sample, ...patch }, slug).ok).toBe(false);
  });
});

describe("latest comparison feedback", () => {
  const week = sample.week_start;
  const actions = { week, retry: () => {}, useSaved: () => {} };
  it.each([
    ["empty", "아직 공개된 응답이 없습니다"], ["partial", "여섯 답변이 모두 확인되지 않았습니다"],
    ["offline", "실시간 조회가 연결되지 않은 환경"], ["invalid", "원문의 형식을 확인"],
    ["unavailable", "원문을 가져오지 못했습니다"], ["timeout", "조회 시간이 초과"],
    ["quota", "조회 한도"], ["stale", "이전 자료가 도착"],
  ] as const)("gives an actionable %s message without losing the selected week", (reason, label) => {
    const html = renderToStaticMarkup(createElement(SourceStatus, { ...actions, state: { status: "error", reason } }));
    expect(html).toContain('role="alert"');
    expect(html).toContain(week);
    expect(html).toContain(label);
    expect(html).toContain("저장본으로 돌아가기");
    expect(html.includes("다시 시도</button>")).toBe(!["offline", "quota"].includes(reason));
  });
  it("distinguishes initial loading and a delayed response", () => {
    for (const status of ["loading", "slow"] as const) {
      const html = renderToStaticMarkup(createElement(SourceStatus, { ...actions, state: { status } }));
      expect(html).toContain('role="status"');
      expect(html).toContain(status === "loading" ? "확인하는 중" : "늦어지고");
    }
  });
  it("never passes an unknown error or invalid timestamp to the UI", () => {
    const good = { ok: true, source: "api", data: sample, checkedAt: Date.now() };
    for (const value of [null, { ok: false, reason: "untrusted body" }, { ...good, checkedAt: 9e15 },
      { ...good, source: "unknown" }, { ...good, data: [] }]) {
      expect(readSourceResult(value, slug, week)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(readSourceResult(good, slug, week).ok).toBe(true);
    expect(readSourceResult(good, slug, "2027-01-03")).toEqual({ ok: false, reason: "stale" });
  });
});

describe("server-only latest question route", () => {
  const upstream = vi.fn<typeof fetch>();
  beforeEach(() => {
    vi.stubEnv("GENRANK_API_KEY", "test-only");
    vi.stubEnv("GENRANK_API_BASE_URL", "https://www.genrank.com/api/v2");
    vi.stubGlobal("fetch", upstream.mockReset());
    vi.spyOn(quota, "getGlobalQuotaGuard").mockReturnValue(new quota.QuotaGuard({ dailySoftCap: 5 }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("documents both real request paths and recovers after an empty response", async () => {
    const intro = readFileSync("README.md", "utf8").split("\n").slice(0, 15).join("\n");
    const bank = archive.find(q => q.question.slug === "financial-banks-best-general-3" && q.week_start === sample.week_start)!;
    const local = "/api/review/latest?slug=" + bank.question.slug;
    const remote = "https://www.genrank.com/api/v2/questions/" + bank.question.slug + "/results?language=ko";
    expect(intro).toContain("GET " + local);
    expect(intro).toContain("GET " + remote);
    expect(intro).toMatch(/npm ci.+npm run dev/);
    vi.stubEnv("GENRANK_API_BASE_URL", "");
    upstream.mockImplementationOnce(input => GET(new Request("http://localhost" + input)))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockImplementationOnce(input => GET(new Request("http://localhost" + input)))
      .mockResolvedValueOnce(Response.json(bank));
    const load = () => fetchReview(bank.question.slug, bank.week_start, new AbortController().signal);
    expect(await load()).toEqual({ status: "error", reason: "empty" });
    expect(await load()).toMatchObject({ status: "ready", source: "api", current: { slug: bank.question.slug } });
    expect(upstream.mock.calls.map(([url]) => url)).toEqual([local, remote, local, remote]);
    expect(upstream.mock.calls[0][1]?.headers).toBeUndefined();
  });

  it("accepts no raw manuscript or arbitrary endpoint and skips upstream without credentials", async () => {
    for (const arg of ["", "slug=unknown", query + "&draft=text", query + "&" + query]) {
      expect((await request(arg)).status).toBe(400);
    }
    vi.stubEnv("GENRANK_API_KEY", "");
    expect(await (await request()).json()).toEqual({ ok: false, reason: "offline" });
    expect(upstream).not.toHaveBeenCalled();
  });
  it.each([
    [429, "quota"], [403, "unavailable"], [500, "unavailable"], [204, "empty"], [200, "invalid"],
  ] as const)("does not expose upstream error text for HTTP %i", async (code, reason) => {
    upstream.mockResolvedValue(new Response(code === 204 ? null : "untrusted information", { status: code }));
    expect(await (await request()).json()).toEqual({ ok: false, reason });
  });
  it("aborts a slow request and makes no automatic retries", async () => {
    vi.useFakeTimers();
    upstream.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const pending = request();
    await vi.advanceTimersByTimeAsync(8100);
    expect(await (await pending).json()).toEqual({ ok: false, reason: "timeout" });
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it("does not cache stale, empty or partial results", async () => {
    for (const [data, reason] of [
      [{ ...sample, responses: [] }, "empty"],
      [{ ...sample, partial: true }, "partial"],
      [archive.find(q => q.question.slug === slug && q.week_start === "2026-12-20"), "stale"],
    ] as const) {
      upstream.mockResolvedValueOnce(Response.json(data));
      expect(await (await request()).json()).toEqual({ ok: false, reason });
    }
  });
  it("combines simultaneous reads, strips private fields and expires the comparison cache", async () => {
    vi.useFakeTimers();
    upstream.mockImplementation(async () => Response.json({ ...sample, internal: "test-only" }));
    const [first, second] = await Promise.all([request(), request()]);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][0]).toBe("https://www.genrank.com/api/v2/questions/" + slug + "/results?language=ko");
    expect(await first.text()).not.toContain("test-only");
    const res = await second.json();
    expect(res).toMatchObject({ ok: true, source: "api", data: { week_start: sample.week_start } });
    expect(await (await request()).json()).toMatchObject({ source: "cache", checkedAt: res.checkedAt });
    expect(upstream).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(await (await request()).json()).toMatchObject({ source: "api" });
    expect(upstream).toHaveBeenCalledTimes(2);
  });
});
