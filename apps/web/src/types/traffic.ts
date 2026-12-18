export type VehicleCategoryCode =
  | "car"
  | "two_wheeler"
  | "three_wheeler"
  | "bus"
  | "lcv"
  | "truck"
  | "bicycle";

export type CongestionLevel = "low" | "moderate" | "high" | "severe" | null;

export type TurningDirection = "left" | "straight" | "right";

export type AggregationIntervalMinutes = 15 | 30 | 60;

export type HistoricalAggregationInterval = 15 | 30 | 60 | 1440;

export type HistoricalDatePresetId =
  | "latest_day"
  | "last_7_days"
  | "all_14_days"
  | "custom";

export type ObservationWindowId = "full" | "morning_peak" | "early_ramp";

export interface VehicleCategoryDefinition {
  code: VehicleCategoryCode;
  name: string;
  shortName: string;
  pcuFactor: number;
  displayOrder: number;
  color: string;
}

export interface SimulationProvenance {
  isSimulated: true;
  dataSource: "simulated";
  modeLabel: "Simulated Dataset";
  regionLabel: string;
  sampleObservationTimestamp: string;
  observationIntervalLabel: string;
  sourceNote: string;
}

export interface JunctionMetadata {
  id: string;
  code: string;
  name: string;
  corridor: string;
  city: string;
  junctionType: string;
  laneCount: number;
  hourlyCapacityPcu: number;
  isActive: boolean;
}

export interface TurningMovementCounts {
  left: number;
  straight: number;
  right: number;
}

export interface ObservationIntervalRecord {
  observationId: string;
  junctionId: string;
  intervalStart: string;
  intervalEnd: string;
  congestionIndex: number | null;
  averageSpeedKmh: number | null;
  vehicleCategoryTotals: Record<VehicleCategoryCode, number>;
  turningMovements: TurningMovementCounts | null;
}

export interface IllustrativeForecastSummary {
  horizonMinutes: 30;
  isPredicted: true;
  isSimulatedBasis: true;
  availability: "illustrative" | "unavailable";
  predictedVehiclesByJunction: Record<string, number | null>;
}

export interface ObservationFilterState {
  junctionId: string; // "all" or JunctionMetadata.id
  windowId: ObservationWindowId;
  intervalMinutes: AggregationIntervalMinutes;
  junctionSort: "desc" | "asc";
}

export interface TrafficTrendBucket {
  bucketStart: string;
  bucketEnd: string;
  labelIst: string;
  rangeLabelIst: string;
  observationCount: number;
  junctionCount: number;
  totalVehicles: number;
  averageCongestionIndex: number | null;
  vehicleCategoryTotals: Record<VehicleCategoryCode, number>;
}

export interface VehicleCategoryDistributionItem {
  code: VehicleCategoryCode;
  name: string;
  shortName: string;
  displayOrder: number;
  totalVehicles: number;
  percentageShare: number;
  color: string;
}

export interface JunctionOverviewRow {
  junctionId: string;
  code: string;
  name: string;
  corridor: string;
  junctionType: string;
  laneCount: number;
  hourlyCapacityPcu: number;
  observedVehicles: number;
  percentageOfTotal: number;
  observationCount: number;
  averageCongestionIndex: number | null;
  averageSpeedKmh: number | null;
  congestionLevel: CongestionLevel;
  observationPeriodLabel: string;
}

export interface DashboardSummaryKpis {
  totalObservedVehicles: number;
  monitoredJunctionsCount: number;
  highCongestionJunctionsCount: number;
  moderateCongestionJunctionsCount: number;
  lowCongestionJunctionsCount: number;
  unknownCongestionJunctionsCount: number;
  forecast30MinVehicles: number | null;
  forecastAvailability: "illustrative" | "unavailable";
}

export interface DashboardAnalyticsDataset {
  provenance: SimulationProvenance;
  junctions: readonly JunctionMetadata[];
  observations: readonly ObservationIntervalRecord[];
  forecast: IllustrativeForecastSummary;
}

export interface ComputedDashboardAnalytics {
  summary: DashboardSummaryKpis;
  trendBuckets: TrafficTrendBucket[];
  vehicleDistribution: VehicleCategoryDistributionItem[];
  junctionRows: JunctionOverviewRow[];
  selectedJunctionLabel: string;
  selectedWindowLabel: string;
  observationPeriodRangeIst: string;
  totalReconciledCategoryVehicles: number;
  totalReconciledTrendVehicles: number;
}

export type CongestionFilterValue =
  | "all"
  | "low"
  | "moderate"
  | "high"
  | "severe"
  | "unclassified";

export interface JunctionMonitoringFilterState {
  windowId: ObservationWindowId;
  intervalMinutes: AggregationIntervalMinutes;
  searchQuery: string;
  congestionFilter: CongestionFilterValue;
  sortBy: "volume" | "name";
  sortOrder: "desc" | "asc";
  selectedJunctionId: string | null;
}

export interface CongestionDistributionItem {
  key: Exclude<CongestionFilterValue, "all">;
  label: string;
  count: number;
  percentageShare: number;
  color: string;
}

export interface JunctionDetailView {
  junction: JunctionOverviewRow;
  trendBuckets: TrafficTrendBucket[];
  vehicleDistribution: VehicleCategoryDistributionItem[];
  turningSummary: {
    left: number;
    straight: number;
    right: number;
    totalClassified: number;
    leftShare: number;
    straightShare: number;
    rightShare: number;
  };
}

export interface ComputedJunctionMonitoringView {
  summary: {
    monitoredJunctionsCount: number;
    totalObservedVehicles: number;
    highestVolumeJunction: JunctionOverviewRow | null;
    highCongestionJunctionsCount: number;
    unclassifiedCount: number;
  };
  congestionDistribution: CongestionDistributionItem[];
  rows: JunctionOverviewRow[];
  selectedDetail: JunctionDetailView | null;
  observationPeriodRangeIst: string;
}

export interface TurningPatternsFilterState {
  junctionId: string; // "all" or JunctionMetadata.id
  windowId: ObservationWindowId;
  sortBy: "total" | "left" | "straight" | "right" | "name";
  sortOrder: "desc" | "asc";
}

export interface TurningDirectionSummary {
  direction: TurningDirection;
  label: string;
  count: number;
  percentageShare: number;
  color: string;
}

export interface JunctionTurningRow {
  junctionId: string;
  code: string;
  name: string;
  corridor: string;
  junctionType: string;
  left: number;
  straight: number;
  right: number;
  totalClassified: number;
  leftShare: number;
  straightShare: number;
  rightShare: number;
}

export interface ComputedTurningPatternsView {
  summary: {
    totalObservedVehicles: number;
    totalClassifiedMovements: number;
    unclassifiedVehicles: number;
    leftCount: number;
    leftShare: number;
    straightCount: number;
    straightShare: number;
    rightCount: number;
    rightShare: number;
  };
  directions: TurningDirectionSummary[];
  byJunction: JunctionTurningRow[];
  selectedJunctionLabel: string;
  observationPeriodRangeIst: string;
  categoryCrossClassificationSupported: false;
}

export type UpcomingModuleIcon =
  | "turning"
  | "historical"
  | "forecasting"
  | "simulation";

export interface UpcomingModuleCard {
  id: string;
  title: string;
  category: string;
  icon: UpcomingModuleIcon;
  description: string;
  keyDimensions: string;
  accent: "brand" | "forecast" | "neutral";
}

export interface HistoricalDatasetArchive {
  provenance: SimulationProvenance;
  junctions: readonly JunctionMetadata[];
  observations: readonly ObservationIntervalRecord[];
  availableStartDateIst: string; // YYYY-MM-DD
  availableEndDateIst: string; // YYYY-MM-DD
  storedIntervalMinutes: 15;
}

export interface HistoricalFilterState {
  presetId: HistoricalDatePresetId;
  startDateIst: string; // YYYY-MM-DD
  endDateIst: string; // YYYY-MM-DD (inclusive calendar day in UI)
  junctionId: string; // "all" or JunctionMetadata.id
  categoryCode: "all" | VehicleCategoryCode;
  intervalMinutes: HistoricalAggregationInterval;
  comparisonJunctionIds: string[];
  tableSortBy: "timestamp" | "vehicles";
  tableSortOrder: "desc" | "asc";
  tablePage: number;
}

export interface HistoricalValidationResult {
  valid: boolean;
  errorCode:
    | "INVALID_DATE_FORMAT"
    | "INVALID_DATE_RANGE"
    | "DATE_RANGE_TOO_LARGE"
    | "UNSUPPORTED_AGGREGATION_INTERVAL"
    | "INVALID_JUNCTION"
    | null;
  errorMessage: string | null;
  daySpan: number;
}

export interface HistoricalTrendPoint {
  bucketStart: string;
  bucketEnd: string;
  labelIst: string;
  fullLabelIst: string;
  totalVehicles: number;
  observationCount: number;
  averageCongestionIndex: number | null;
  vehicleCategoryTotals: Record<VehicleCategoryCode, number>;
}

export interface PeakHourSlot {
  hourIst: number;
  hourLabel: string;
  totalVehicles: number;
  averageVehiclesPerDay: number;
  observedDaysCount: number;
}

export interface JunctionComparisonSeriesPoint {
  bucketStart: string;
  labelIst: string;
  fullLabelIst: string;
  valuesByJunction: Record<string, number | null>;
}

export interface CongestionHeatmapColumn {
  key: string;
  label: string;
  fullLabel: string;
}

export interface CongestionHeatmapCell {
  columnKey: string;
  junctionId: string;
  averageCongestionIndex: number | null;
  congestionLevel: CongestionLevel;
  observedVehicles: number;
  observationCount: number;
}

export interface CongestionHeatmapRow {
  junctionId: string;
  code: string;
  name: string;
  cells: CongestionHeatmapCell[];
}

export interface HistoricalPeriodComparison {
  status: "available" | "insufficient_data";
  reason: string | null;
  currentLabel: string;
  previousLabel: string;
  currentVehicles: number;
  previousVehicles: number;
  absoluteDelta: number;
  percentageDelta: number | null;
  currentCoveragePct: number;
  previousCoveragePct: number;
}

export interface HistoricalObservationTableRow {
  observationId: string;
  junctionId: string;
  junctionCode: string;
  junctionName: string;
  intervalStart: string;
  intervalEnd: string;
  timestampLabelIst: string;
  observedVehicles: number;
  dominantCategoryLabel: string;
  dominantCategoryCount: number;
  congestionIndex: number | null;
  congestionLevel: CongestionLevel;
  intervalMinutes: number;
}

export interface HistoricalInsightItem {
  id: string;
  label: string;
  value: string;
  detail: string;
}

export interface ComputedHistoricalAnalyticsView {
  validation: HistoricalValidationResult;
  summary: {
    totalObservedVehicles: number;
    averageVehiclesPerInterval: number;
    intervalCount: number;
    observedDaysCount: number;
    busiestPeriodLabel: string | null;
    busiestPeriodVehicles: number;
    highestVolumeJunction: {
      junctionId: string;
      code: string;
      name: string;
      vehicles: number;
    } | null;
  };
  trendPoints: HistoricalTrendPoint[];
  peakHours: PeakHourSlot[];
  isSingleDayView: boolean;
  comparisonSeries: {
    columns: JunctionComparisonSeriesPoint[];
    activeJunctionIds: string[];
  };
  heatmap: {
    columns: CongestionHeatmapColumn[];
    rows: CongestionHeatmapRow[];
    hasCongestionData: boolean;
  };
  periodComparison: HistoricalPeriodComparison;
  insights: HistoricalInsightItem[];
  table: {
    rows: HistoricalObservationTableRow[];
    totalRows: number;
    totalPages: number;
    currentPage: number;
  };
  selectedScopeLabel: string;
  selectedCategoryLabel: string;
}
