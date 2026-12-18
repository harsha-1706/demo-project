import { TrafficAnalyticsView } from "@/components/analytics/TrafficAnalyticsView";
import { AppShell } from "@/components/layout/AppShell";
import { buildLiveProvenance } from "@/lib/api-mappers";

export default function HistoricalAnalyticsPage() {
  const provenance = buildLiveProvenance({
    intervalLabel: "Live REST · PostgreSQL",
  });

  return (
    <AppShell
      activeNavId="traffic-analytics"
      provenance={provenance}
      breadcrumbLabel="Historical Analytics"
      pageTitle="Historical Traffic Analytics"
      pageDescription="Analyze multi-day simulated traffic trends, peak-hour demand, 7-category fleet composition, and congestion history via Express REST APIs."
    >
      <TrafficAnalyticsView />
    </AppShell>
  );
}
