import { HistoricalAnalyticsView } from "@/components/analytics/HistoricalAnalyticsView";
import { AppShell } from "@/components/layout/AppShell";
import { getHistoricalDatasetArchive } from "@/lib/api-client";

export default async function HistoricalAnalyticsPage() {
  const archive = await getHistoricalDatasetArchive();

  return (
    <AppShell
      activeNavId="traffic-analytics"
      provenance={archive.provenance}
      breadcrumbLabel="Traffic Analytics"
      pageTitle="Historical Traffic Analytics"
      pageDescription="Analyze multi-day simulated traffic trends, peak-hour demand, fleet composition, and congestion history across Bengaluru demo junctions."
    >
      <HistoricalAnalyticsView archive={archive} />
    </AppShell>
  );
}
