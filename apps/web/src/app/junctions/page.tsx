import { JunctionMonitoringView } from "@/components/junctions/JunctionMonitoringView";
import { AppShell } from "@/components/layout/AppShell";
import { getDashboardAnalyticsDataset } from "@/lib/api-client";

export default async function JunctionsPage() {
  const dataset = await getDashboardAnalyticsDataset();

  return (
    <AppShell
      activeNavId="junction-monitoring"
      provenance={dataset.provenance}
      breadcrumbLabel="Junction Monitoring"
      pageTitle="Junction Monitoring"
      pageDescription="Monitor and compare simulated traffic observations across monitored urban junctions."
    >
      <JunctionMonitoringView dataset={dataset} />
    </AppShell>
  );
}
