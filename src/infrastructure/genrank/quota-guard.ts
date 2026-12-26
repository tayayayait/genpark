import fs from "node:fs";
import path from "node:path";
import type { QuotaMode } from "@/domain/types";

export interface QuotaLedgerState {
  dateKst: string;
  usedCount: number;
  dailyLimit: number;
  dailySoftCap: number;
  monthLimit: number | null;
  monthRemaining: number | null;
  lastUpdatedAt: string;
}

export function getKstDateString(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

/**
 * Atomic Quota Budget Guard + Singleflight Request Coalescer.
 * Protects GenRank API daily limits (1,000/day contest or 100/day standard)
 * by reserving a safety buffer and switching automatically to Snapshot-Only mode.
 */
export class QuotaGuard {
  private state: QuotaLedgerState;
  private readonly persistPath: string | null;
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(options?: {
    dailyLimit?: number;
    dailySoftCap?: number;
    persistPath?: string | null;
  }) {
    const dailyLimit = options?.dailyLimit ?? 1000;
    const configuredSoftCap =
      options?.dailySoftCap ??
      Number(process.env.GENRANK_DAILY_SOFT_CAP || Math.floor(dailyLimit * 0.9));
    this.persistPath = options?.persistPath ?? null;

    this.state = {
      dateKst: getKstDateString(),
      usedCount: 0,
      dailyLimit,
      dailySoftCap: Math.min(configuredSoftCap, dailyLimit),
      monthLimit: null,
      monthRemaining: null,
      lastUpdatedAt: new Date().toISOString(),
    };

    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.persistPath) return;
    try {
      if (fs.existsSync(this.persistPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.persistPath, "utf8")) as QuotaLedgerState;
        if (parsed.dateKst === getKstDateString()) {
          this.state = { ...this.state, ...parsed };
        }
      }
    } catch {
      // Ignore corrupt disk ledger; reset cleanly
    }
  }

  private saveToDisk(): void {
    if (!this.persistPath) return;
    try {
      fs.mkdirSync(path.dirname(this.persistPath), { recursive: true });
      fs.writeFileSync(this.persistPath, JSON.stringify(this.state, null, 2), "utf8");
    } catch {
      // Read-only serverless filesystem (e.g. Vercel) safely stays in memory
    }
  }

  private rolloverIfNewDay(): void {
    const today = getKstDateString();
    if (this.state.dateKst !== today) {
      this.state.dateKst = today;
      this.state.usedCount = 0;
      this.state.lastUpdatedAt = new Date().toISOString();
      this.saveToDisk();
    }
  }

  /**
   * Synchronizes with authoritative GenRank API response headers.
   * Automatically adapts soft cap if key is standard (100/day) vs contest (1,000/day).
   */
  public syncFromHeaders(headers: {
    limit?: string | null;
    remaining?: string | null;
    monthLimit?: string | null;
    monthRemaining?: string | null;
  }): void {
    this.rolloverIfNewDay();
    const limit = headers.limit ? Number(headers.limit) : NaN;
    const remaining = headers.remaining ? Number(headers.remaining) : NaN;
    const mLimit = headers.monthLimit ? Number(headers.monthLimit) : NaN;
    const mRem = headers.monthRemaining ? Number(headers.monthRemaining) : NaN;

    if (Number.isFinite(limit) && limit > 0) {
      this.state.dailyLimit = limit;
      // Preserve 10% emergency buffer automatically
      const envCap = Number(process.env.GENRANK_DAILY_SOFT_CAP || "900");
      this.state.dailySoftCap = Math.min(envCap, Math.max(1, Math.floor(limit * 0.9)));
    }
    if (Number.isFinite(remaining) && remaining >= 0) {
      this.state.usedCount = Math.max(0, this.state.dailyLimit - remaining);
    }
    if (Number.isFinite(mLimit)) this.state.monthLimit = mLimit;
    if (Number.isFinite(mRem)) this.state.monthRemaining = mRem;
    this.state.lastUpdatedAt = new Date().toISOString();
    this.saveToDisk();
  }

  public canConsume(cost = 1): boolean {
    this.rolloverIfNewDay();
    if (this.state.monthRemaining !== null && this.state.monthRemaining < cost) {
      return false;
    }
    return this.state.usedCount + cost <= this.state.dailySoftCap;
  }

  public tryConsume(cost = 1): boolean {
    this.rolloverIfNewDay();
    if (!this.canConsume(cost)) {
      return false;
    }
    this.state.usedCount += cost;
    this.state.lastUpdatedAt = new Date().toISOString();
    this.saveToDisk();
    return true;
  }

  public getMode(hasApiKey: boolean): QuotaMode {
    if (!hasApiKey) return "demo_offline";
    return this.canConsume(1) ? "live_hybrid" : "snapshot_only";
  }

  public getState(): QuotaLedgerState {
    this.rolloverIfNewDay();
    return { ...this.state };
  }

  /**
   * Singleflight request coalescing: concurrent identical requests share one Promise,
   * preventing duplicate upstream API calls under traffic spikes.
   */
  public async singleflight<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }
    const promise = fn().finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, promise);
    return promise;
  }
}

const globalForQuota = globalThis as unknown as { __citerayQuotaGuard?: QuotaGuard };

export function getGlobalQuotaGuard(): QuotaGuard {
  if (!globalForQuota.__citerayQuotaGuard) {
    const ledgerPath = path.join(process.cwd(), "data", "runtime-cache", "quota-ledger.json");
    globalForQuota.__citerayQuotaGuard = new QuotaGuard({
      dailyLimit: 1000,
      dailySoftCap: Number(process.env.GENRANK_DAILY_SOFT_CAP || "900"),
      persistPath: ledgerPath,
    });
  }
  return globalForQuota.__citerayQuotaGuard;
}
