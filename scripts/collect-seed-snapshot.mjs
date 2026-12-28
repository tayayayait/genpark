import fs from "node:fs";
import path from "node:path";
import { syncReviews } from "./review-archive.mjs";

/**
 * Budget-conscious GenRank API v2 snapshot collector.
 * A full refresh uses up to 45 requests before retries. Publish only a complete edition.
 */

const rootDir = process.cwd();
const envPath = path.join(rootDir, ".env.local");
const envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const keyMatch = envContent.match(/^GENRANK_API_KEY=(.+)$/m);
const apiKey = process.env.GENRANK_API_KEY || (keyMatch ? keyMatch[1].trim() : "");

if (!apiKey) {
  console.error("GENRANK_API_KEY is missing. Set it in .env.local to sync live snapshots.");
  process.exit(1);
}

const BASE = "https://www.genrank.com/api/v2";
const probeDir = path.join(rootDir, "data", "probe");
fs.mkdirSync(probeDir, { recursive: true });

let callsMade = 0;
let lastQuota = { limit: null, remaining: null };
let latestWeek;

async function apiGet(endpoint, cacheFile, retries = 0) {
  // Never reuse a previous week's responses. Always ask /runs for the latest edition.
  const full = latestWeek && cacheFile ? path.join(probeDir, latestWeek, cacheFile) : null;
  if (full) {
    if (fs.existsSync(full)) {
      return JSON.parse(fs.readFileSync(full, "utf8"));
    }
  }
  if (callsMade > 0) await new Promise((resolve) => setTimeout(resolve, 6100));
  const url = `${BASE}${endpoint}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  callsMade += 1;
  lastQuota = {
    limit: res.headers.get("x-quota-limit"),
    remaining: res.headers.get("x-quota-remaining"),
  };
  if (res.status === 429) {
    const retrySec = Number(res.headers.get("retry-after") || "15");
    console.log(`  [429] Retry-After ${retrySec}s on ${endpoint}`);
    if (retries < 2 && retrySec >= 0 && retrySec <= 65) {
      await new Promise((r) => setTimeout(r, (retrySec + 1) * 1000));
      return apiGet(endpoint, cacheFile, retries + 1);
    }
    throw new Error(`Quota exceeded on ${endpoint}`);
  }
  if (!res.ok) {
    throw new Error(`GenRank HTTP ${res.status} on ${endpoint}`);
  }
  const json = await res.json();
  const week = json?.week_start ?? json?.meta?.week_start;
  if (!json || typeof json !== "object" || json.partial === true ||
      (Array.isArray(json.partial) && json.partial.length) || (latestWeek && week && week !== latestWeek)) {
    throw new Error(`Incomplete or inconsistent data on ${endpoint}`);
  }
  console.log(
    `  [OK #${callsMade}] ${endpoint} (quota=${lastQuota.remaining}/${lastQuota.limit})`
  );
  if (full) {
    fs.writeFileSync(full, JSON.stringify(json), "utf8");
  }
  return json;
}

async function main() {
  const runs = await apiGet("/runs?language=ko&weeks=4");
  const latest = runs.runs?.[0];
  if (latest?.status !== "completed" || !/^\d{4}-\d{2}-\d{2}$/.test(latest.week_start)) {
    throw new Error("Latest measurement is not complete. Keeping the saved snapshot.");
  }
  latestWeek = latest.week_start;
  const outPath = path.join(rootDir, "data", "live-snapshot.json");
  fs.mkdirSync(path.join(probeDir, latestWeek), { recursive: true });
  if (process.argv.includes("--reviews")) {
    return syncReviews(rootDir, latestWeek, outPath, apiGet);
  }
  if (fs.existsSync(outPath) && JSON.parse(fs.readFileSync(outPath, "utf8")).latestWeek === latestWeek) {
    console.log(`Already current: ${latestWeek}`);
    return;
  }
  const models = await apiGet("/models?language=ko", "models.json");
  const modelsRegional = await apiGet("/models?language=ko&scope=regional", "models-regional.json");
  const regions = await apiGet("/regions?language=ko", "regions.json");
  const categories = await apiGet("/categories?language=ko&limit=100", "categories.json");
  const sources = await apiGet("/sources?language=ko&limit=30", "sources.json");

  // 1. Search Toss slug + key featured brands via entity overview (single call per brand!)
  const tossSearch = await apiGet(`/entities/search?language=ko&q=${encodeURIComponent("토스")}&limit=5`, "search-toss.json");
  const tossSlug = tossSearch?.entities?.[0]?.slug || null;

  const brandSlugs = [
    tossSlug,
    "카카오뱅크",
    "kb국민은행",
    "유니클로",
    "무신사-스탠다드",
    "올리브영",
    "기아-ev3",
    "현대-캐스퍼-일렉트릭",
    "notion-2",
    "숨고",
  ].filter(Boolean);

  const entityOverviews = {};
  for (const slug of brandSlugs) {
    const safeName = Buffer.from(slug).toString("base64url");
    const data = await apiGet(
      `/entities/${encodeURIComponent(slug)}/overview?language=ko`,
      `overview-${safeName}.json`
    );
    if (data) entityOverviews[slug] = data;
  }

  // 2. Category rankings, matrix (4w mentions/trials for Wilson CI!), and citations for 4 showcase categories
  const showcaseCategories = [
    "services-financial",
    "products-fashion",
    "products-beauty",
    "products-vehicles",
  ];
  const categoryData = {};
  for (const catKey of showcaseCategories) {
    const rankings = await apiGet(
      `/categories/${encodeURIComponent(catKey)}/rankings?language=ko&limit=15`,
      `cat-rank-${catKey}.json`
    );
    const matrix = await apiGet(
      `/categories/${encodeURIComponent(catKey)}/matrix?language=ko&limit=15`,
      `cat-matrix-${catKey}.json`
    );
    const citations = await apiGet(
      `/categories/${encodeURIComponent(catKey)}/citations?language=ko&limit=15&urls=3`,
      `cat-cit-${catKey}.json`
    );
    categoryData[catKey] = { rankings, matrix, citations };
  }

  // 3. Real question results (with full AI response_text & citations!) from top questions of featured brands
  const questionSlugs = [];
  for (const slug of Object.keys(entityOverviews)) {
    const ov = entityOverviews[slug];
    const qList = ov.top_questions || ov.questions || [];
    for (const q of qList.slice(0, 1)) {
      const qSlug = q.slug || q.question_slug;
      if (qSlug && !questionSlugs.includes(qSlug)) {
        questionSlugs.push(qSlug);
      }
    }
    if (questionSlugs.length >= 4) break;
  }

  const questionResults = {};
  for (const qSlug of questionSlugs) {
    const safeQ = Buffer.from(qSlug).toString("base64url");
    const qRes = await apiGet(
      `/questions/${encodeURIComponent(qSlug)}/results?language=ko`,
      `qres-${safeQ}.json`
    );
    if (qRes) questionResults[qSlug] = qRes;
  }

  // 4. Local 75-region live showcase samples (dental clinics in key regions)
  const sampleRegions = [
    "seoul-gangnam",
    "gg-bundang",
    "busan-haeundae",
    "daegu-suseong",
    "daejeon",
    "jeju",
  ];
  const regionalSamples = {};
  for (const regSlug of sampleRegions) {
    const qList = await apiGet(
      `/categories/services-health-dental/questions?language=ko&region_id=${encodeURIComponent(regSlug)}&limit=3`,
      `reg-q-${regSlug}.json`
    );
    const firstQ = qList?.questions?.[0]?.slug;
    let firstResult = null;
    if (firstQ) {
      firstResult = await apiGet(
        `/questions/${encodeURIComponent(firstQ)}/results?language=ko&region_id=${encodeURIComponent(regSlug)}`,
        `reg-res-${regSlug}.json`
      );
    }
    regionalSamples[regSlug] = {
      questions: qList?.questions || [],
      result: firstResult,
    };
  }

  if (!models.models?.length || !regions.regions?.length || !categories.categories?.length ||
      !entityOverviews["토스"]?.entity || !Object.keys(questionResults).length ||
      !regionalSamples["seoul-gangnam"]?.result?.responses?.length) {
    throw new Error("Missing required data. Keeping the saved snapshot.");
  }
  const snapshot = {
    generatedAt: new Date().toISOString(),
    source: "GenRank.com API v2",
    latestWeek,
    methodologyVersion: models.meta?.methodology_version,
    models,
    modelsRegional,
    runs,
    sources,
    categories,
    regions,
    entityOverviews,
    categoryData,
    questionResults,
    regionalSamples,
  };

  const tempPath = path.join(rootDir, "data", `live-snapshot.${process.pid}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(snapshot), "utf8");
  fs.renameSync(tempPath, outPath);
  const sizeKb = Math.round(fs.statSync(outPath).size / 1024);
  console.log(`\nDONE! Saved ${outPath} (${sizeKb} KB), new API calls made: ${callsMade}, quota remaining: ${lastQuota.remaining}/${lastQuota.limit}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
