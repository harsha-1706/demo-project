import { AppShell } from "@/components/layout/AppShell";
import { SimulationView } from "@/components/simulation/SimulationView";
import { buildLiveProvenance } from "@/lib/api-mappers";

export default function SimulationPage() {
  const provenance = buildLiveProvenance({
    intervalLabel: "Simulation Engine · Manual Trigger",
  });

  return (
    <AppShell
      activeNavId="simulation"
      provenance={provenance}
      breadcrumbLabel="Simulation"
      pageTitle="Traffic Simulation Controls"
      pageDescription="Inspect active synthetic scenarios and generate structured demo traffic batches through PostgreSQL RPC."
    >
      <SimulationView />
    </AppShell>
  );
}
