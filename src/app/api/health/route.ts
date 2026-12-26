import { NextResponse } from "next/server";
import { getQuotaStatus } from "@/infrastructure/genrank/repository";

export async function GET() {
  const quota = getQuotaStatus();
  return NextResponse.json(
    {
      status: "ok",
      service: "CiteRay",
      source: "GenRank.com API v2",
      edition: quota.latestEdition,
      methodologyVersion: quota.methodologyVersion,
      quotaMode: quota.mode,
      quotaRemainingPercent: Math.round((quota.dailyRemaining / Math.max(1, quota.dailyLimit)) * 100),
      cacheEntries: quota.cacheEntries,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
