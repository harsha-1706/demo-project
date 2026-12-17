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
      breadcrumbLabel="Traffic Analytics"
      pageTitle="Traffic Trends & Congestion Analytics"
      pageDescription="Analyze multi-interval simulated traffic volumes, 7-category fleet composition, speed estimates, and congestion patterns."
    >
      <TrafficAnalyticsView />
    </AppShell>
  );
}
