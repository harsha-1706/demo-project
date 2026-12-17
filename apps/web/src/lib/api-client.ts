import {
  getSimulatedHistoricalArchive,
  SIMULATED_DASHBOARD_DATASET,
} from "@/data/simulated-analytics";
import type {
  DashboardAnalyticsDataset,
  HistoricalDatasetArchive,
} from "@/types/traffic";

/**
 * REST integration boundary for TrafficPulse.
 *
 * Prepared for future integration (Stage FE-06) with the Express.js REST API
 * documented in `backend/docs/FRONTEND_INTEGRATION_GUIDE.md` (`/api/v1/analytics/*`,
 * `/api/v1/junctions`, `/api/v1/vehicle-categories`).
 *
 * During FE-02 through FE-04, this boundary returns deterministic simulated
 * fixtures aligned with backend response shapes and never connects directly
 * to Supabase.
 */
export interface ApiClientConfig {
  baseUrl: string | null;
  mode: "simulated" | "rest";
}

export function getApiClientConfig(): ApiClientConfig {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || null;

  return {
    baseUrl: configuredBaseUrl,
    mode: "simulated",
  };
}

export async function getDashboardAnalyticsDataset(): Promise<DashboardAnalyticsDataset> {
  return SIMULATED_DASHBOARD_DATASET;
}

export async function getHistoricalDatasetArchive(): Promise<HistoricalDatasetArchive> {
  return getSimulatedHistoricalArchive();
}
