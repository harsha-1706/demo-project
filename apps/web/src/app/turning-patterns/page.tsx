import { Suspense } from "react";
import { AnalyticsLoadingState } from "@/components/dashboard/AnalyticsStates";
import { AppShell } from "@/components/layout/AppShell";
import { TurningPatternsView } from "@/components/turning/TurningPatternsView";
import { buildLiveProvenance } from "@/lib/api-mappers";

export default function TurningPatternsPage() {
  const provenance = buildLiveProvenance({
    intervalLabel: "Live REST · PostgreSQL",
  });

  return (
    <AppShell
      activeNavId="turning-patterns"
      provenance={provenance}
      breadcrumbLabel="Turning Patterns"
      pageTitle="Turning Pattern Analytics"
      pageDescription="Understand directional turning movement distribution across monitored junctions via live REST APIs."
    >
      <Suspense fallback={<AnalyticsLoadingState heightClass="h-[360px]" />}>
        <TurningPatternsView />
      </Suspense>
    </AppShell>
  );
}
