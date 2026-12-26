import { describe, it, expect } from "vitest";
import { QuotaGuard } from "@/infrastructure/genrank/quota-guard";

describe("QuotaGuard (Zero-Exhaustion Protection & Singleflight)", () => {
  it("enforces soft cap and transitions cleanly to snapshot_only mode", () => {
    const guard = new QuotaGuard({ dailyLimit: 100, dailySoftCap: 2, persistPath: null });

    expect(guard.getMode(true)).toBe("live_hybrid");
    expect(guard.tryConsume(1)).toBe(true);
    expect(guard.tryConsume(1)).toBe(true);
    expect(guard.canConsume(1)).toBe(false);
    expect(guard.tryConsume(1)).toBe(false);
    expect(guard.getMode(true)).toBe("snapshot_only");
    expect(guard.getMode(false)).toBe("demo_offline");
  });

  it("adapts automatically when syncing authoritative GenRank response headers", () => {
    const guard = new QuotaGuard({ dailyLimit: 1000, dailySoftCap: 900, persistPath: null });
    guard.syncFromHeaders({
      limit: "100",
      remaining: "10",
      monthLimit: "1000",
      monthRemaining: "910",
    });

    const state = guard.getState();
    expect(state.dailyLimit).toBe(100);
    expect(state.dailySoftCap).toBe(90);
    expect(state.usedCount).toBe(90);
    expect(guard.canConsume(1)).toBe(false);
    expect(guard.getMode(true)).toBe("snapshot_only");
  });

  it("coalesces concurrent identical requests via singleflight (1 upstream execution)", async () => {
    const guard = new QuotaGuard({ dailyLimit: 1000, dailySoftCap: 900, persistPath: null });
    let executions = 0;

    const task = () =>
      guard.singleflight("brand:toss", async () => {
        executions += 1;
        await new Promise((r) => setTimeout(r, 25));
        return { brand: "토스", ok: true };
      });

    const results = await Promise.all([task(), task(), task(), task(), task()]);
    expect(executions).toBe(1);
    expect(results).toHaveLength(5);
    expect(results.every((r) => r.brand === "토스")).toBe(true);
  });
});
