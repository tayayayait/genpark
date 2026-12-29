import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/og/[type]/route";

describe("Korean share cards", () => {
  it.each([
    ["review", "slug=financial-banks-best-general-3&brand=카카오뱅크&week=2026-12-20&claim=first"],
    ["review", "slug=personal-finance-apps-ko&brand=토스&week=2026-12-27&claim=first"],
    ["brand", "brand=토스"],
    ["region", "region=seoul-gangnam&industry=services-health-dental"],
  ])("renders the complete %s PNG from the bundled snapshot", async (type, query) => {
    const request = new NextRequest(`http://localhost/api/og/${type}?${query}`);
    const response = await GET(request, { params: Promise.resolve({ type }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/png");

    // Font errors surface when next/og renders the response stream.
    const png = Buffer.from(await response.arrayBuffer());
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
    expect(png.subarray(-8, -4).toString("ascii")).toBe("IEND");
  });
});
