import { Suspense } from "react";
import { AnalyticsLoadingState } from "@/components/dashboard/AnalyticsStates";
import { AppShell } from "@/components/layout/AppShell";
import { TurningPatternsView } from "@/components/turning/TurningPatternsView";
import { getDashboardAnalyticsDataset } from "@/lib/api-client";

export default async function TurningPatternsPage() {
  const dataset = await getDashboardAnalyticsDataset();

  return (
    <AppShell
      activeNavId="turning-patterns"
      provenance={dataset.provenance}
      breadcrumbLabel="Turning Patterns"
      pageTitle="Turning Pattern Analytics"
      pageDescription="Understand vehicle movement patterns and directional traffic distribution across monitored junctions."
    >
      <Suspense fallback={<AnalyticsLoadingState heightClass="h-[360px]" />}>
        <TurningPatternsView dataset={dataset} />
      </Suspense>
    </AppShell>
  );
}
