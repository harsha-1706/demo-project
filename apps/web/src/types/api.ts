/**
 * TypeScript contracts matching the TrafficPulse Express REST API (`/api/v1/*`).
 */

export type ApiCongestionLevel = "low" | "moderate" | "high" | "severe";

export type ApiVehicleCategoryCode =
  | "car"
  | "two_wheeler"
  | "three_wheeler"
  | "bus"
  | "lcv"
  | "truck"
  | "bicycle";

export interface ApiEnvelope<T, M = Record<string, unknown>> {
  success: true;
  data: T;
  meta?: M;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
  };
  timestamp?: string;
}

export interface HealthDto {
  success: true;
  service: string;
  status: string;
  environment: string;
  apiVersion: string;
  database: {
    checked: boolean;
    note: string;
  };
  timestamp: string;
}

export interface DatabaseHealthDto {
  success: true;
  service: string;
  status: string;
  environment: string;
  apiVersion: string;
  database: {
    connected: boolean;
    status: string;
    verifiedTable: string;
    vehicleCategoryCount: number;
    expectedCategoriesVerified: boolean;
    vehicleCategories: Array<{
      code: string;
      name: string;
      pcu_factor: number;
      display_order: number;
    }>;
  };
  timestamp: string;
}

export interface VehicleCategoryDto {
  id: string;
  code: ApiVehicleCategoryCode;
  name: string;
  pcuFactor: number;
  displayOrder: number;
  description: string | null;
}

export interface JunctionDto {
  id: string;
  code: string;
  name: string;
  corridor: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  junctionType: string | null;
  laneCount: number | null;
  hourlyCapacityPcu: number | null;
  isActive: boolean;
}

export interface SimulationScenarioDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scenarioType: string;
  intervalMinutes: number;
  windowStart: string | null;
  windowEnd: string | null;
  parameters: Record<string, unknown>;
  isDefault: boolean;
  isActive: boolean;
  isSimulated: boolean;
}

export interface SimulationGenerateRequest {
  scenarioId?: string;
  scenarioCode?: string;
  junctionIds?: string[];
  startTimestamp: string;
  intervalCount: number;
  intervalMinutes?: number;
}

export interface SimulationGenerateResponse {
  isSimulated: boolean;
  dataSource: "simulated";
  scenario: {
    id: string;
    code: string;
    name: string;
  };
  windowStart: string;
  windowEnd: string;
  intervalMinutes: number;
  intervalCount: number;
  junctionCount: number;
  insertedObservations: number;
  insertedVehicleCounts: number;
  insertedTurningMovements: number;
}

export interface ApiCategoryDistributionItem {
  code: ApiVehicleCategoryCode;
  name: string;
  displayOrder: number;
  totalVehicles: number;
  percentageShare: number;
  pcuContribution: number;
}

export interface ApiIntervalSummary {
  observationId: string;
  junctionId?: string;
  junctionCode?: string;
  junctionName?: string;
  intervalStart: string;
  intervalEnd: string;
  totalVehicles: number;
  totalPcu: number;
  congestionIndex: number;
  congestionLevel: ApiCongestionLevel;
  avgSpeedKmh?: number | null;
}

export interface OverviewAnalyticsDto {
  totalJunctions: number;
  observedJunctionCount: number;
  totalObservations: number;
  totalVehicles: number;
  totalPcu: number;
  averageCongestionIndex: number | null;
  peakTrafficInterval: ApiIntervalSummary | null;
  mostCongestedJunction: {
    junctionId: string;
    junctionCode: string;
    junctionName: string;
    corridor: string | null;
    averageCongestionIndex: number;
    maxCongestionIndex: number;
    totalVehicles: number;
    observationCount: number;
  } | null;
  vehicleCategoryDistribution: ApiCategoryDistributionItem[];
  datasetRange: {
    start: string | null;
    end: string | null;
  };
  isSimulated: boolean;
  dataSource: "simulated";
}

export interface ApiTurningSide {
  count: number;
  percentageShare: number;
}

export interface ApiTurningBreakdown {
  totalMovements: number;
  left: ApiTurningSide;
  right: ApiTurningSide;
  straight: ApiTurningSide;
}

export interface JunctionAnalyticsDto {
  junction: JunctionDto;
  observationCount: number;
  totalVehicles: number;
  totalPcu: number;
  averageCongestionIndex: number | null;
  averageSpeedKmh: number | null;
  highestTrafficInterval: ApiIntervalSummary | null;
  lowestTrafficInterval: ApiIntervalSummary | null;
  vehicleCategoryDistribution: ApiCategoryDistributionItem[];
  turningMovementDistribution: ApiTurningBreakdown;
  datasetRange: {
    start: string | null;
    end: string | null;
  };
  isSimulated: boolean;
  dataSource: "simulated";
}

export interface ApiTrafficTrendBucket {
  bucketStart: string;
  bucketEnd: string;
  intervalMinutes: number;
  observationCount: number;
  junctionCount: number;
  totalVehicles: number;
  totalPcu: number;
  averageCongestionIndex: number;
  averageSpeedKmh: number | null;
  vehicleCategoryTotals: Record<ApiVehicleCategoryCode, number>;
}

export interface TrafficTrendsDto {
  buckets: ApiTrafficTrendBucket[];
  partialBucketsExcluded: number;
  intervalMinutes: number;
  isSimulated: boolean;
  dataSource: "simulated";
}

export interface VehicleDistributionDto {
  observationCount: number;
  totalVehicles: number;
  totalPcu: number;
  observationPeriod: {
    start: string | null;
    end: string | null;
  };
  categories: ApiCategoryDistributionItem[];
  isSimulated: boolean;
  dataSource: "simulated";
}

export interface ApiJunctionCongestionSummary {
  junctionId: string;
  junctionCode: string;
  junctionName: string;
  corridor: string | null;
  observationCount: number;
  averageCongestionIndex: number;
  averageCongestionLevel: ApiCongestionLevel;
  maxCongestionIndex: number;
  peakCongestionLevel: ApiCongestionLevel;
  levelDistribution: {
    low: number;
    moderate: number;
    high: number;
    severe: number;
  };
}

export interface CongestionAnalyticsDto {
  summary: {
    observationCount: number;
    averageCongestionIndex: number | null;
    maxCongestionIndex: number | null;
    levelDistribution: {
      low: number;
      moderate: number;
      high: number;
      severe: number;
    };
    mostCongestedJunction: ApiJunctionCongestionSummary | null;
  };
  junctionSummaries: ApiJunctionCongestionSummary[];
  timeSeries: Array<{
    bucketStart: string;
    bucketEnd: string;
    observationCount: number;
    averageCongestionIndex: number;
    maxCongestionIndex: number;
    dominantCongestionLevel: ApiCongestionLevel;
  }>;
  observationPeriod: {
    start: string | null;
    end: string | null;
  };
  isSimulated: boolean;
  dataSource: "simulated";
}

export interface TurningMovementsAnalyticsDto {
  observationCount: number;
  observationPeriod: {
    start: string | null;
    end: string | null;
  };
  totals: ApiTurningBreakdown;
  byJunction: Array<
    {
      junctionId: string;
      junctionCode: string;
      junctionName: string;
      corridor: string | null;
    } & ApiTurningBreakdown
  >;
  isSimulated: boolean;
  dataSource: "simulated";
}

export interface ForecastCategoryBreakdownItem {
  categoryCode: ApiVehicleCategoryCode;
  categoryName: string;
  predictedVehicleCount: number;
  predictedPcu: number;
  confidenceLower: number | null;
  confidenceUpper: number | null;
}

export interface ForecastRecordDto {
  id: string;
  junctionId: string;
  junctionCode: string | null;
  junctionName: string | null;
  corridor: string | null;
  scenarioId: string | null;
  targetIntervalStart: string;
  targetIntervalEnd: string;
  horizonMinutes: 15 | 30 | 60 | 120;
  predictedVehicleCount: number;
  predictedPcu: number | null;
  predictedCongestionIndex: number;
  predictedCongestionLevel: ApiCongestionLevel;
  estimatedSpeedKmh: number | null;
  confidenceLower: number | null;
  confidenceUpper: number | null;
  confidenceScore: number | null;
  modelName: string;
  modelVersion: string;
  forecastGeneratedAt: string;
  isPredicted: boolean;
  isSimulatedBasis: boolean;
  categoryBreakdown: ForecastCategoryBreakdownItem[];
}

export interface ForecastGenerateRequest {
  scenarioId?: string;
  scenarioCode?: string;
  junctionIds?: string[];
  startTimestamp: string;
  horizonMinutes: 15 | 30 | 60 | 120;
  intervalMinutes?: 15;
}

export interface ForecastGenerateResponse {
  forecastGeneratedAt: string;
  modelName: string;
  modelVersion: string;
  scenario: {
    id: string;
    code: string;
    name: string;
  };
  horizonMinutes: number;
  intervalMinutes: number;
  junctionsProcessed: number;
  intervalsPerJunction: number;
  aggregateForecastCount: number;
  categoryForecastCount: number;
  insertedForecasts: number;
  forecastRange: {
    start: string;
    end: string;
  };
  isPredicted: boolean;
  isSimulatedBasis: boolean;
}

export interface ForecastComparisonRecord {
  forecastId: string;
  observationId: string;
  junctionId: string;
  junctionCode: string | null;
  junctionName: string | null;
  targetIntervalStart: string;
  targetIntervalEnd: string;
  horizonMinutes: number;
  forecastGeneratedAt: string;
  actualVehicles: number;
  predictedVehicles: number;
  vehicleDifference: number;
  vehicleAbsoluteError: number;
  vehiclePercentageError: number | null;
  actualPcu: number;
  predictedPcu: number;
  pcuDifference: number;
  actualCongestionIndex: number;
  predictedCongestionIndex: number;
  actualCongestionLevel: ApiCongestionLevel;
  predictedCongestionLevel: ApiCongestionLevel;
  isPredicted: boolean;
  isSimulatedBasis: boolean;
}

export interface ForecastComparisonDto {
  evaluation: {
    status: "evaluated" | "insufficient_data";
    matchedCount: number;
    vehicleMetrics: {
      mae: number | null;
      rmse: number | null;
      mape: number | null;
      mapeSampleCount: number;
    };
    pcuMetrics: {
      mae: number | null;
      rmse: number | null;
    };
    note?: string;
  };
  comparisons: ForecastComparisonRecord[];
  isPredicted: boolean;
  isSimulatedBasis: boolean;
}

export interface AnalyticsQueryParams {
  start?: string;
  end?: string;
  junctionId?: string;
  scenarioId?: string;
  intervalMinutes?: 15 | 30 | 60 | 1440;
  limit?: number;
}

export interface ForecastQueryParams {
  start?: string;
  end?: string;
  junctionId?: string;
  scenarioId?: string;
  horizonMinutes?: 15 | 30 | 60 | 120;
  limit?: number;
}

export interface AiCategoryPredictionItem {
  categoryCode: ApiVehicleCategoryCode;
  categoryName: string;
  predictedVehicleCount: number;
  predictedPcu: number;
  sharePct: number;
}

export interface AiPredictionIntervalItem {
  timestamp: string;
  intervalEnd: string;
  predictedVehicleCount: number;
  predictedPCU: number;
  predictedCongestionIndex: number;
  congestionLevel: string;
  congestionTier: ApiCongestionLevel;
  estimatedSpeedKmh: number;
  confidenceLower: number;
  confidenceUpper: number;
  confidenceScore: number;
  historicalBaselineAtInterval: number | null;
  deltaFromRecentAverage: number;
  categoryBreakdown: AiCategoryPredictionItem[];
}

export interface AiExplanationDto {
  summary: string;
  highlights: string[];
  provider: string;
  llmModel?: string;
  mode: "llm_grounded" | "structured_analytics_fallback";
  llmUsed: boolean;
  fallbackReason?: string;
  isSimulationData: boolean;
}

export interface AiPredictionContinuityDto {
  status: "contiguous" | "minor_gap_detected" | "irregular_intervals_detected";
  originGapMinutes: number;
  maxAllowedOriginGapMinutes: number;
  latestObservationEnd: string;
  internalGapCount: number;
  irregularIntervalCount: number;
  malformedSkippedCount: number;
  contiguousLagCount: number;
}

export interface AiAnalyticsSummaryDto {
  junctionId: string;
  junctionCode: string;
  junctionName: string;
  corridor: string | null;
  predictionHorizon: number;
  modelName: string;
  modelType: string;
  trend: {
    direction: "increasing" | "decreasing" | "stable";
    percentChange: number;
    firstPredictedVehicles: number;
    lastPredictedVehicles: number;
    averagePredictedVehicles: number;
  };
  peakInterval: {
    timestamp: string;
    intervalEnd: string;
    predictedVehicleCount: number;
    predictedPCU: number;
    congestionLevel: string;
  };
  highCongestionIntervals: Array<{
    timestamp: string;
    intervalEnd: string;
    predictedVehicleCount: number;
    congestionLevel: string;
  }>;
  dominantCategories: Array<{
    categoryCode: ApiVehicleCategoryCode;
    categoryName: string;
    predictedVehicleCount: number;
    predictedPcu: number;
    sharePct: number;
  }>;
  historicalComparison: {
    priorIntervalsUsed: number;
    recentAverageVehicles: number;
    recentAveragePcu: number;
    predictedAverageVehicles: number;
    deltaVehicles: number;
  };
  continuity?: AiPredictionContinuityDto;
  comparativeJunctionNote?: string | null;
}

export interface AiPredictRequest {
  junctionId?: string;
  junctionIds?: string[];
  scenarioId?: string;
  scenarioCode?: string;
  startTimestamp?: string;
  horizonMinutes: 15 | 30 | 60 | 120;
  intervalMinutes?: 15;
  persist?: boolean;
  includeExplanation?: boolean;
}

export interface AiPredictResponse {
  junctionId: string;
  junctionCode: string;
  junctionName: string;
  predictionOrigin: string;
  continuity?: AiPredictionContinuityDto;
  predictionHorizon: 15 | 30 | 60 | 120;
  intervalMinutes: number;
  unit: "vehicles";
  predictions: AiPredictionIntervalItem[];
  analyticsSummary: AiAnalyticsSummaryDto;
  explanation: AiExplanationDto | null;
  model: string;
  modelVersion: string;
  modelType: string;
  storageStatus: string;
  insertedForecasts: number;
  dataSource: "synthetic_historical_observations";
  isSimulationData: true;
  isPredicted: true;
}

export interface AiStoredPredictionItem {
  id: string;
  junctionId: string;
  junctionCode: string | null;
  junctionName: string | null;
  corridor: string | null;
  scenarioId: string | null;
  timestamp: string;
  intervalEnd: string;
  horizonMinutes: 15 | 30 | 60 | 120;
  predictedVehicleCount: number;
  predictedPCU: number | null;
  predictedCongestionIndex: number;
  congestionTier: ApiCongestionLevel;
  congestionLevel: string;
  estimatedSpeedKmh: number;
  confidenceLower: number | null;
  confidenceUpper: number | null;
  confidenceScore: number | null;
  model: string;
  modelVersion: string;
  forecastGeneratedAt: string;
  isPredicted: true;
  isSimulationData: true;
  dataSource: "synthetic_historical_observations";
  categoryBreakdown: Array<{
    categoryCode: ApiVehicleCategoryCode | null;
    categoryName: string | null;
    predictedVehicleCount: number;
    predictedPcu: number | null;
  }>;
}

export interface AiJunctionPredictionsResponse {
  junction: {
    id: string;
    code: string;
    name: string;
    corridor: string | null;
  };
  source: "stored_predictions" | "on_demand_ml_inference";
  predictions: AiStoredPredictionItem[];
  analyticsSummary?: AiAnalyticsSummaryDto;
}

export interface AiEvaluationMetricsRow {
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  mapeSampleCount?: number;
  r2: number | null;
  foldCount?: number;
}

export interface AiWalkForwardFoldDto {
  foldId: string;
  regimeLabel: string;
  isValidFold: boolean;
  exclusionReason: string | null;
  trainStepRange: string;
  valStepRange: string;
  trainSampleCount: number;
  valSampleCount: number;
  trainWindow: { start: string; end: string };
  valWindow: { start: string; end: string };
  trainRegimeCounts?: Record<string, number>;
  valRegimeCounts?: Record<string, number>;
  metrics: Record<string, AiEvaluationMetricsRow>;
}

export interface AiModelEvaluationDto {
  modelName: string;
  modelVersion: string;
  selectedModelType: string;
  selectedModelKind: string;
  trainedAt: string;
  dataSource: string;
  datasetSourceDetail: string;
  isSimulationData: true;
  datasetSummary: {
    junction_count: number;
    observation_count: number;
    total_vehicles: number;
    total_pcu: number;
  };
  splitStrategy: {
    method: string;
    targetFormulation?: string;
    totalFolds?: number;
    validFoldsEvaluated?: number;
    excludedFolds?: string[];
    exportedArtifactTrainStepRange?: string;
    exportedArtifactHoldoutStepRange?: string;
    trainSampleCount: number;
    testSampleCount: number;
    trainWindow: { start: string; end: string };
    testWindow: { start: string; end: string };
  };
  featuresUsed: string[];
  topFeatureImportances: Array<{ feature: string; importance: number }>;
  walkForwardFolds?: AiWalkForwardFoldDto[];
  validFoldAverageComparison?: Record<string, AiEvaluationMetricsRow>;
  allFoldAverageComparison?: Record<string, AiEvaluationMetricsRow>;
  oneStepTestComparison: Record<string, AiEvaluationMetricsRow>;
  multiStepHorizonComparison: Record<
    string,
    {
      horizonMinutes: number;
      steps: number;
      sampleCount: number;
      mlModel: AiEvaluationMetricsRow;
      statisticalBaseline: AiEvaluationMetricsRow;
      residualAbsMean?: number;
      residualAbsStd?: number;
    }
  >;
  limitations: string[];
}
