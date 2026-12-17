import { ForecastingView } from "@/components/forecasting/ForecastingView";
import { AppShell } from "@/components/layout/AppShell";
import { buildLiveProvenance } from "@/lib/api-mappers";

export default function ForecastingPage() {
  const provenance = buildLiveProvenance({
    intervalLabel: "Statistical Forecast · Simulated Basis",
  });

  return (
    <AppShell
      activeNavId="forecasting"
      provenance={provenance}
      breadcrumbLabel="Forecasting"
      pageTitle="Short-Term Traffic Forecasting"
      pageDescription="Generate and evaluate statistical baseline forecasts (15–120 min) derived from simulated traffic observations."
    >
      <ForecastingView />
    </AppShell>
  );
}
