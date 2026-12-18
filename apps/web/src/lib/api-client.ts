import type {
  AiAnalyticsSummaryDto,
  AiExplanationDto,
  AiJunctionPredictionsResponse,
  AiModelEvaluationDto,
  AiPredictRequest,
  AiPredictResponse,
  AnalyticsQueryParams,
  ApiEnvelope,
  ApiErrorEnvelope,
  CongestionAnalyticsDto,
  DatabaseHealthDto,
  ForecastComparisonDto,
  ForecastGenerateRequest,
  ForecastGenerateResponse,
  ForecastQueryParams,
  ForecastRecordDto,
  HealthDto,
  JunctionAnalyticsDto,
  JunctionDto,
  OverviewAnalyticsDto,
  SimulationGenerateRequest,
  SimulationGenerateResponse,
  SimulationScenarioDto,
  TrafficTrendsDto,
  TurningMovementsAnalyticsDto,
  VehicleCategoryDto,
  VehicleDistributionDto,
} from "@/types/api";

const DEFAULT_API_BASE_URL = "http://localhost:5000/api/v1";
export interface ApiClientConfig {
  baseUrl: string;
  mode: "rest";
}

export function getApiClientConfig(): ApiClientConfig {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  const rawBaseUrl = configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
  return {
    baseUrl: rawBaseUrl.replace(/\/+$/, ""),
    mode: "rest",
  };
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly timestamp: string | null;
  readonly isNetworkError: boolean;

  constructor(options: {
    message: string;
    status: number;
    code: string;
    timestamp?: string | null;
    isNetworkError?: boolean;
  }) {
    super(options.message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.timestamp = options.timestamp ?? null;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

export function isApiClientError(err: unknown): err is ApiClientError {
  return err instanceof ApiClientError;
}

function buildQueryString(params?: object): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

async function requestRawJson<T extends { success: boolean }>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const { baseUrl } = getApiClientConfig();
  const url = `${baseUrl}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError({
      message: `Unable to reach the TrafficPulse backend API at ${baseUrl}. Ensure the Express server is running.`,
      status: 0,
      code: "NETWORK_ERROR",
      isNetworkError: true,
    });
  }

  let parsed: T | ApiErrorEnvelope | null = null;
  try {
    parsed = (await response.json()) as T | ApiErrorEnvelope;
  } catch {
    throw new ApiClientError({
      message: `Backend API returned an unreadable response (HTTP ${response.status}).`,
      status: response.status,
      code: "INVALID_RESPONSE",
    });
  }

  if (!response.ok || !parsed || parsed.success !== true) {
    const errorBody = parsed && "error" in parsed ? parsed.error : null;
    throw new ApiClientError({
      message:
        errorBody?.message ??
        `TrafficPulse API request failed with HTTP ${response.status}.`,
      status: response.status,
      code: errorBody?.code ?? `HTTP_${response.status}`,
      timestamp: parsed && "timestamp" in parsed ? parsed.timestamp ?? null : null,
    });
  }

  return parsed as T;
}

async function requestApi<T, M = Record<string, unknown>>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<ApiEnvelope<T, M>> {
  return requestRawJson<ApiEnvelope<T, M>>(path, options);
}

export async function fetchHealth(signal?: AbortSignal) {
  return requestRawJson<HealthDto>("/health", { signal });
}

export async function fetchDatabaseHealth(signal?: AbortSignal) {
  return requestRawJson<DatabaseHealthDto>("/health/database", { signal });
}

export async function fetchVehicleCategories(signal?: AbortSignal) {
  return requestApi<VehicleCategoryDto[], { count: number; apiVersion: string }>(
    "/vehicle-categories",
    { signal }
  );
}

export async function fetchJunctions(signal?: AbortSignal) {
  return requestApi<JunctionDto[], { count: number; apiVersion: string }>(
    "/junctions",
    { signal }
  );
}

export async function fetchJunctionById(id: string, signal?: AbortSignal) {
  return requestApi<JunctionDto>(`/junctions/${encodeURIComponent(id)}`, { signal });
}

export async function fetchSimulationScenarios(signal?: AbortSignal) {
  return requestApi<
    SimulationScenarioDto[],
    { count: number; apiVersion: string; isSimulated: boolean }
  >("/simulation/scenarios", { signal });
}

export async function generateSimulation(
  payload: SimulationGenerateRequest,
  signal?: AbortSignal
) {
  return requestApi<
    SimulationGenerateResponse,
    { apiVersion: string; isSimulated: boolean; note: string }
  >("/simulation/generate", {
    method: "POST",
    body: payload,
    signal,
  });
}

export async function fetchAnalyticsOverview(
  params?: Pick<AnalyticsQueryParams, "start" | "end" | "scenarioId">,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<OverviewAnalyticsDto>(`/analytics/overview${qs}`, { signal });
}

export async function fetchJunctionAnalytics(
  junctionId: string,
  params?: Pick<AnalyticsQueryParams, "start" | "end" | "scenarioId">,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<JunctionAnalyticsDto>(
    `/analytics/junctions/${encodeURIComponent(junctionId)}${qs}`,
    { signal }
  );
}

export async function fetchTrafficTrends(
  params?: AnalyticsQueryParams,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<TrafficTrendsDto>(`/analytics/traffic-trends${qs}`, { signal });
}

export async function fetchVehicleDistribution(
  params?: Pick<AnalyticsQueryParams, "start" | "end" | "junctionId" | "scenarioId">,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<VehicleDistributionDto>(
    `/analytics/vehicle-distribution${qs}`,
    { signal }
  );
}

export async function fetchCongestionAnalytics(
  params?: Omit<AnalyticsQueryParams, "limit">,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<CongestionAnalyticsDto>(`/analytics/congestion${qs}`, {
    signal,
  });
}

export async function fetchTurningMovements(
  params?: Pick<AnalyticsQueryParams, "start" | "end" | "junctionId" | "scenarioId">,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<TurningMovementsAnalyticsDto>(
    `/analytics/turning-movements${qs}`,
    { signal }
  );
}

export async function generateForecasts(
  payload: ForecastGenerateRequest,
  signal?: AbortSignal
) {
  return requestApi<
    ForecastGenerateResponse,
    {
      apiVersion: string;
      isPredicted: boolean;
      isSimulatedBasis: boolean;
      note: string;
      insertedForecasts: number;
    }
  >("/forecasts/generate", {
    method: "POST",
    body: payload,
    signal,
  });
}

export async function fetchForecasts(
  params?: ForecastQueryParams,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<
    ForecastRecordDto[],
    {
      apiVersion: string;
      isPredicted: boolean;
      isSimulatedBasis: boolean;
      count: number;
    }
  >(`/forecasts${qs}`, { signal });
}

export async function fetchForecastById(id: string, signal?: AbortSignal) {
  return requestApi<ForecastRecordDto>(`/forecasts/${encodeURIComponent(id)}`, {
    signal,
  });
}

export async function fetchJunctionForecasts(
  junctionId: string,
  params?: Omit<ForecastQueryParams, "junctionId">,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<{
    junction: {
      id: string;
      code: string;
      name: string;
      corridor: string | null;
    };
    forecasts: ForecastRecordDto[];
  }>(`/forecasts/junctions/${encodeURIComponent(junctionId)}${qs}`, {
    signal,
  });
}

export async function fetchForecastComparison(
  params?: ForecastQueryParams,
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<
    ForecastComparisonDto,
    {
      apiVersion: string;
      isPredicted: boolean;
      isSimulatedBasis: boolean;
      matchedCount: number;
      evaluationStatus: "evaluated" | "insufficient_data";
    }
  >(`/forecasts/compare${qs}`, { signal });
}

export async function predictTrafficWithAi(
  payload: AiPredictRequest,
  signal?: AbortSignal
) {
  return requestApi<AiPredictResponse>("/ai/predict", {
    method: "POST",
    body: payload,
    signal,
  });
}

export async function fetchAiModelEvaluation(signal?: AbortSignal) {
  return requestApi<AiModelEvaluationDto>("/ai/model/evaluation", { signal });
}

export async function fetchJunctionAiPredictions(
  junctionId: string,
  params?: {
    horizonMinutes?: 15 | 30 | 60 | 120;
    live?: boolean;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = buildQueryString(params);
  return requestApi<AiJunctionPredictionsResponse>(
    `/ai/predictions/${encodeURIComponent(junctionId)}${qs}`,
    { signal }
  );
}

export async function explainAiPrediction(
  payload: { analyticsSummary: AiAnalyticsSummaryDto } | AiPredictRequest,
  signal?: AbortSignal
) {
  return requestApi<{
    explanation: AiExplanationDto;
    analyticsSummary: AiAnalyticsSummaryDto;
    isPredicted: boolean;
    isSimulationData: boolean;
  }>("/ai/explain", {
    method: "POST",
    body: payload,
    signal,
  });
}
