import { getHomeDashboardData } from "@/infrastructure/genrank/repository";
import { HomeClient } from "@/components/home/HomeClient";

export const dynamic = "force-dynamic";

export const metadata = { title: "브랜드와 지역 탐색" };

export default async function ExplorePage() {
  const data = await getHomeDashboardData();
  return <HomeClient data={data} />;
}
