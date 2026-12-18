import { OverviewDashboard } from "@/components/dashboard/OverviewDashboard";
import { AppShell } from "@/components/layout/AppShell";
import { buildLiveProvenance } from "@/lib/api-mappers";

export default function DashboardOverviewPage() {
  const provenance = buildLiveProvenance({
    intervalLabel: "Live REST · PostgreSQL",
  });

  return (
    <AppShell
      activeNavId="overview"
      provenance={provenance}
      hidePageHeading
    >
      <OverviewDashboard />
    </AppShell>
  );
}
