import { OverviewDashboard } from "@/components/dashboard/OverviewDashboard";
import { AppShell } from "@/components/layout/AppShell";
import { UPCOMING_MODULES } from "@/data/simulated-analytics";
import { getDashboardAnalyticsDataset } from "@/lib/api-client";

export default async function HomePage() {
  const dataset = await getDashboardAnalyticsDataset();

  return (
    <AppShell activeNavId="overview" provenance={dataset.provenance}>
      <OverviewDashboard
        dataset={dataset}
        upcomingModules={UPCOMING_MODULES}
      />
    </AppShell>
  );
}
