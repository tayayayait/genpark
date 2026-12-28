import { normalizeEngineId } from "./analytics";
import { reviewTopics, services, type Edition, type RawQuestion, type Review } from "./review";

const failures = ["offline", "quota", "timeout", "unavailable", "empty", "partial", "invalid", "stale"] as const;
export type ReviewFailure = typeof failures[number];
export type SourceResult =
  | { ok: true; checkedAt: number; source: "api" | "cache"; data: RawQuestion }
  | { ok: false; reason: ReviewFailure };

type Parsed = { ok: true; data: RawQuestion } | { ok: false; reason: "empty" | "partial" | "invalid" };
type Row = RawQuestion["responses"][number];

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === "string" && !!value.trim();
}

function week(value: unknown): value is string {
  if (!text(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Project only the public fields used by the proof sheet. Never forward upstream metadata.
export function parseReviewSource(value: unknown, slug: string): Parsed {
  const invalid = { ok: false, reason: "invalid" } as const;
  const partial = { ok: false, reason: "partial" } as const;
  if (!record(value) || !reviewTopics.some(t => t.slug === slug)) return invalid;
  const { question, week_start, methodology_version, meta } = value;
  if (value.partial !== undefined && value.partial !== false &&
      !(Array.isArray(value.partial) && value.partial.length === 0)) return partial;
  if (!record(question) || question.slug !== slug || !text(question.text) ||
      !Array.isArray(question.categories) || !question.categories.length || !question.categories.every(text) ||
      !week(week_start) || !text(methodology_version) || !Array.isArray(value.responses) ||
      !Array.isArray(value.models)) return invalid;
  if (meta !== undefined && (!record(meta) || (meta.week_start !== undefined && meta.week_start !== week_start) ||
      (meta.language !== undefined && meta.language !== "ko") ||
      (meta.methodology_version !== undefined && meta.methodology_version !== methodology_version))) return invalid;
  if (!value.responses.length) return { ok: false, reason: "empty" };
  if (value.models.length !== Object.keys(services).length || value.models.length !== value.responses.length) return partial;
  const models: RawQuestion["models"] = [];
  const responses: Row[] = [];
  const seen = new Set<string>();
  for (const model of value.models) {
    if (!record(model) || !text(model.model_id) || !text(model.name)) return invalid;
    const engine = normalizeEngineId(model.model_id);
    if (!engine || seen.has(engine)) return partial;
    seen.add(engine);
    const row: unknown = value.responses.find(r => record(r) && r.model_id === model.model_id);
    if (!record(row) || row.week_start !== week_start || row.status !== "ok" || !text(row.response_text)) return partial;
    if (!text(row.measured_at) || !Number.isFinite(Date.parse(row.measured_at)) ||
        !Array.isArray(row.entities) || !Array.isArray(row.citations)) return invalid;
    const entities: Row["entities"] = [];
    const citations: Row["citations"] = [];
    for (const e of row.entities) {
      if (!record(e) || !text(e.role)) return invalid;
      if (e.role !== "answer") continue;
      if (!text(e.id) || !text(e.slug) || !text(e.name) ||
          !(e.rank === null || typeof e.rank === "number" && Number.isSafeInteger(e.rank) && e.rank >= 1)) return invalid;
      entities.push({ id: e.id, slug: e.slug, name: e.name, rank: e.rank, role: e.role });
    }
    for (const c of row.citations) {
      if (!record(c) || !text(c.url)) return invalid;
      try {
        const link = new URL(c.url);
        if (!["http:", "https:"].includes(link.protocol) || link.username || link.password) continue;
        citations.push({ url: link.href, title: text(c.title) ? c.title : null });
      } catch { continue; }
    }
    models.push({ model_id: model.model_id, name: model.name });
    responses.push({ model_id: model.model_id, week_start, status: "ok", measured_at: row.measured_at,
      response_text: row.response_text, entities, citations });
  }
  return { ok: true, data: { week_start, methodology_version, models, responses,
    question: { slug, text: question.text, categories: question.categories } } };
}

// The browser validates the relay response too. Error bodies never become UI text.
export function readSourceResult(body: unknown, slug: string, latestWeek: string): SourceResult {
  const invalid = { ok: false, reason: "invalid" } as const;
  if (!record(body)) return invalid;
  if (body.ok === false) {
    const reason = failures.find(code => code === body.reason);
    return reason ? { ok: false, reason } : invalid;
  }
  if (body.ok !== true || typeof body.checkedAt !== "number" || !Number.isSafeInteger(body.checkedAt) ||
      body.checkedAt <= 0 || !Number.isFinite(new Date(body.checkedAt).getTime()) ||
      (body.source !== "api" && body.source !== "cache")) return invalid;
  const parsed = parseReviewSource(body.data, slug);
  if (!parsed.ok) return parsed;
  if (parsed.data.week_start < latestWeek) return { ok: false, reason: "stale" };
  return { ...parsed, source: body.source, checkedAt: body.checkedAt };
}

// Match services, never array positions. A different version can change the meaning of a count.
export function compareSources(archive: Edition, incoming: Edition, before: Review, after: Review) {
  if (archive.slug !== incoming.slug || incoming.week < archive.week) return null;
  const brands = (r: Review["rows"][number]) => JSON.stringify(r.answers.map(e => [e.id, e.name, e.slug, e.rank]));
  const changes = after.rows.map(row => {
    const old = before.rows.find(item => item.engine === row.engine);
    const changed = !old || old.id !== row.id || old.text !== row.text || old.issue !== row.issue ||
      old.first?.id !== row.first?.id || old.rank !== row.rank ||
      brands(old) !== brands(row) ||
      JSON.stringify(old.links) !== JSON.stringify(row.links);
    return { row, old, changed };
  });
  return {
    changes, differentSetup: archive.version !== incoming.version || archive.text !== incoming.text ||
      changes.some(({ row, old }) => row.id !== old?.id) || before.total !== after.total,
    count: changes.filter(c => c.changed).length,
  };
}
