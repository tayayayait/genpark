import { useCallback, useEffect, useRef, useState } from "react";
import { prepareEdition, type Edition } from "@/domain/review";
import { readSourceResult, type ReviewFailure } from "@/domain/review-source";

export type Ready = { status: "ready"; current: Edition; checkedAt: number; source: "api" | "cache" };
export type SourceState = { status: "loading" | "slow" } | { status: "error"; reason: ReviewFailure } | Ready;

export async function fetchReview(slug: string, week: string, signal: AbortSignal): Promise<SourceState> {
  try {
    const response = await fetch("/api/review/latest?" + new URLSearchParams({ slug }), { cache: "no-store", signal });
    if (response.status === 204) return { status: "error", reason: "empty" };
    if (response.status === 429) return { status: "error", reason: "quota" };
    if (response.status === 504) return { status: "error", reason: "timeout" };
    const parsed = readSourceResult(await response.json(), slug, week);
    if (!parsed.ok) return { status: "error", reason: parsed.reason };
    if (!response.ok) return { status: "error", reason: "unavailable" };
    return { status: "ready", current: prepareEdition(parsed.data), checkedAt: parsed.checkedAt, source: parsed.source };
  } catch {
    return { status: "error", reason: signal.aborted ? "timeout" : "unavailable" };
  }
}

// One request per question even when many issues cite it. Never transmit the local journal.
export function useReviewSources(slugs: string[], archive: Record<string, Edition>) {
  const keys = [...new Set(slugs)].sort().join(",");
  const [results, setResults] = useState<Record<string, SourceState>>({});
  const jobs = useRef(new Map<string, { cancel: () => void; started: number }>());
  const refresh = useCallback((slug: string) => {
    if (!Object.hasOwn(archive, slug)) return;
    const running = jobs.current;
    running.get(slug)?.cancel();
    const ctrl = new AbortController();
    const update = (state: SourceState) => setResults(prev => ({ ...prev, [slug]: state }));
    update({ status: "loading" });
    const slow = setTimeout(() => update({ status: "slow" }), 1800);
    const timer = setTimeout(() => ctrl.abort(), 11000);
    const stopTimers = () => { clearTimeout(timer); clearTimeout(slow); };
    const job = {
      started: Date.now(),
      cancel() { stopTimers(); ctrl.abort(); },
    };
    running.set(slug, job);
    void fetchReview(slug, archive[slug].week, ctrl.signal).then(value => {
      stopTimers();
      if (running.get(slug) === job) update(value);
    });
  }, [archive]);

  useEffect(() => {
    const running = jobs.current;
    return () => {
      for (const job of running.values()) job.cancel();
      running.clear();
    };
  }, []);
  useEffect(() => {
    let active = true;
    const sync = () => {
      if (!active || document.visibilityState === "hidden") return;
      for (const slug of keys.split(",")) {
        const job = jobs.current.get(slug);
        if (!job || Date.now() - job.started >= 30 * 60_000) refresh(slug);
      }
    };
    queueMicrotask(sync);
    document.addEventListener("visibilitychange", sync);
    return () => { active = false; document.removeEventListener("visibilitychange", sync); };
  }, [keys, refresh]);
  return { results, refresh };
}
