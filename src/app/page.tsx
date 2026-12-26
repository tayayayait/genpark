import { getHomeDashboardData } from "@/infrastructure/genrank/repository";
import { HomeClient } from "@/components/home/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getHomeDashboardData();
  return <HomeClient data={data} />;
}
