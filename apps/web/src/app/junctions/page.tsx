import { JunctionMonitoringView } from "@/components/junctions/JunctionMonitoringView";
import { AppShell } from "@/components/layout/AppShell";
import { buildLiveProvenance } from "@/lib/api-mappers";

export default function JunctionsPage() {
  const provenance = buildLiveProvenance({
    intervalLabel: "Live REST · PostgreSQL",
  });

  return (
    <AppShell
      activeNavId="junction-monitoring"
      provenance={provenance}
      breadcrumbLabel="Junction Monitoring"
      pageTitle="Junction Monitoring"
      pageDescription="Monitor and compare simulated traffic observations across active demo junctions via Express REST APIs."
    >
      <JunctionMonitoringView />
    </AppShell>
  );
}
