import {
  OBSERVATION_WINDOWS,
  VEHICLE_CATEGORIES,
} from "@/data/simulated-analytics";
import type {
  AggregationIntervalMinutes,
  ComputedDashboardAnalytics,
  ComputedHistoricalAnalyticsView,
  ComputedJunctionMonitoringView,
  ComputedTurningPatternsView,
  CongestionDistributionItem,
  CongestionHeatmapCell,
  CongestionHeatmapColumn,
  CongestionHeatmapRow,
  CongestionLevel,
  DashboardAnalyticsDataset,
  HistoricalDatasetArchive,
  HistoricalFilterState,
  HistoricalInsightItem,
  HistoricalObservationTableRow,
  HistoricalPeriodComparison,
  HistoricalTrendPoint,
  HistoricalValidationResult,
  JunctionComparisonSeriesPoint,
  JunctionDetailView,
  JunctionMetadata,
  JunctionMonitoringFilterState,
  JunctionOverviewRow,
  JunctionTurningRow,
  ObservationFilterState,
  ObservationIntervalRecord,
  ObservationWindowId,
  PeakHourSlot,
  TrafficTrendBucket,
  TurningDirectionSummary,
  TurningPatternsFilterState,
  VehicleCategoryCode,
  VehicleCategoryDistributionItem,
} from "@/types/traffic";

const IST_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatIstTime(utcIso: string): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return IST_TIME_FORMATTER.format(date);
}

export function formatIstRange(startIso: string, endIso: string): string {
  return `${formatIstTime(startIso)}–${formatIstTime(endIso)} IST`;
}

/**
 * Mirrors backend `classifyCongestionLevel` thresholds:
 * low < 0.5, moderate < 0.8, high < 1.0, severe >= 1.0.
 */
export function classifyCongestionLevel(
  congestionIndex: number | null | undefined
): CongestionLevel {
  if (
    congestionIndex === null ||
    congestionIndex === undefined ||
    Number.isNaN(congestionIndex)
  ) {
    return null;
  }
  if (congestionIndex < 0.5) return "low";
  if (congestionIndex < 0.8) return "moderate";
  if (congestionIndex < 1.0) return "high";
  return "severe";
}

export function sumVehicleCategories(
  totals: Record<VehicleCategoryCode, number>
): number {
  return (
    totals.car +
    totals.two_wheeler +
    totals.three_wheeler +
    totals.bus +
    totals.lcv +
    totals.truck +
    totals.bicycle
  );
}

export function computePercentage(part: number, total: number): number {
  if (total <= 0) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

function createEmptyCategoryTotals(): Record<VehicleCategoryCode, number> {
  return {
    car: 0,
    two_wheeler: 0,
    three_wheeler: 0,
    bus: 0,
    lcv: 0,
    truck: 0,
    bicycle: 0,
  };
}

function addCategoryTotals(
  target: Record<VehicleCategoryCode, number>,
  source: Record<VehicleCategoryCode, number>
) {
  target.car += source.car;
  target.two_wheeler += source.two_wheeler;
  target.three_wheeler += source.three_wheeler;
  target.bus += source.bus;
  target.lcv += source.lcv;
  target.truck += source.truck;
  target.bicycle += source.bicycle;
}

function computeBucketStartIso(
  intervalStartIso: string,
  intervalMinutes: AggregationIntervalMinutes
): string {
  const ms = new Date(intervalStartIso).getTime();
  const bucketSizeMs = intervalMinutes * 60 * 1000;
  const bucketStartMs = Math.floor(ms / bucketSizeMs) * bucketSizeMs;
  return new Date(bucketStartMs).toISOString();
}

function filterObservationsByWindow(
  observations: readonly ObservationIntervalRecord[],
  windowId: ObservationWindowId,
  scopedJunctionIds?: Set<string>
): {
  filteredObservations: ObservationIntervalRecord[];
  observationPeriodRangeIst: string;
  selectedWindowLabel: string;
} {
  const windowConfig =
    OBSERVATION_WINDOWS.find((w) => w.id === windowId) ??
    OBSERVATION_WINDOWS[0];

  const windowStartMs = new Date(windowConfig.startUtc).getTime();
  const windowEndMs = new Date(windowConfig.endUtc).getTime();

  const filteredObservations = observations.filter((obs) => {
    if (scopedJunctionIds && !scopedJunctionIds.has(obs.junctionId)) {
      return false;
    }
    const obsStartMs = new Date(obs.intervalStart).getTime();
    const obsEndMs = new Date(obs.intervalEnd).getTime();
    return obsStartMs >= windowStartMs && obsEndMs <= windowEndMs;
  });

  return {
    filteredObservations,
    observationPeriodRangeIst: formatIstRange(
      windowConfig.startUtc,
      windowConfig.endUtc
    ),
    selectedWindowLabel: windowConfig.label,
  };
}

export function aggregateTrendBuckets(
  observations: readonly ObservationIntervalRecord[],
  intervalMinutes: AggregationIntervalMinutes
): TrafficTrendBucket[] {
  if (observations.length === 0) return [];

  const bucketMap = new Map<
    string,
    {
      bucketStart: string;
      bucketEnd: string;
      observationCount: number;
      junctionIds: Set<string>;
      congestionSum: number;
      congestionCount: number;
      vehicleCategoryTotals: Record<VehicleCategoryCode, number>;
    }
  >();

  for (const obs of observations) {
    const bucketStart = computeBucketStartIso(obs.intervalStart, intervalMinutes);
    const bucketEnd = new Date(
      new Date(bucketStart).getTime() + intervalMinutes * 60 * 1000
    ).toISOString();

    let entry = bucketMap.get(bucketStart);
    if (!entry) {
      entry = {
        bucketStart,
        bucketEnd,
        observationCount: 0,
        junctionIds: new Set<string>(),
        congestionSum: 0,
        congestionCount: 0,
        vehicleCategoryTotals: createEmptyCategoryTotals(),
      };
      bucketMap.set(bucketStart, entry);
    }

    entry.observationCount += 1;
    entry.junctionIds.add(obs.junctionId);
    if (obs.congestionIndex !== null && !Number.isNaN(obs.congestionIndex)) {
      entry.congestionSum += obs.congestionIndex;
      entry.congestionCount += 1;
    }
    addCategoryTotals(entry.vehicleCategoryTotals, obs.vehicleCategoryTotals);
  }

  return Array.from(bucketMap.values())
    .sort(
      (a, b) =>
        new Date(a.bucketStart).getTime() - new Date(b.bucketStart).getTime()
    )
    .map((entry) => ({
      bucketStart: entry.bucketStart,
      bucketEnd: entry.bucketEnd,
      labelIst: formatIstTime(entry.bucketStart),
      rangeLabelIst: formatIstRange(entry.bucketStart, entry.bucketEnd),
      observationCount: entry.observationCount,
      junctionCount: entry.junctionIds.size,
      totalVehicles: sumVehicleCategories(entry.vehicleCategoryTotals),
      averageCongestionIndex:
        entry.congestionCount > 0
          ? Number((entry.congestionSum / entry.congestionCount).toFixed(2))
          : null,
      vehicleCategoryTotals: entry.vehicleCategoryTotals,
    }));
}

export function computeVehicleDistribution(
  observations: readonly ObservationIntervalRecord[]
): {
  items: VehicleCategoryDistributionItem[];
  totalVehicles: number;
} {
  const aggregateTotals = createEmptyCategoryTotals();
  for (const obs of observations) {
    addCategoryTotals(aggregateTotals, obs.vehicleCategoryTotals);
  }

  const totalVehicles = sumVehicleCategories(aggregateTotals);

  const items = VEHICLE_CATEGORIES.map((category) => {
    const count = aggregateTotals[category.code];
    return {
      code: category.code,
      name: category.name,
      shortName: category.shortName,
      displayOrder: category.displayOrder,
      totalVehicles: count,
      percentageShare: computePercentage(count, totalVehicles),
      color: category.color,
    };
  });

  return { items, totalVehicles };
}

function buildJunctionRows(
  junctions: readonly JunctionMetadata[],
  observations: readonly ObservationIntervalRecord[],
  observationPeriodRangeIst: string
): JunctionOverviewRow[] {
  const totalAcrossJunctions = observations.reduce(
    (sum, obs) => sum + sumVehicleCategories(obs.vehicleCategoryTotals),
    0
  );

  return junctions.map((junction) => {
    const junctionObs = observations.filter(
      (obs) => obs.junctionId === junction.id
    );
    const observedVehicles = junctionObs.reduce(
      (sum, obs) => sum + sumVehicleCategories(obs.vehicleCategoryTotals),
      0
    );

    const validCongestion = junctionObs
      .map((obs) => obs.congestionIndex)
      .filter((v): v is number => v !== null && !Number.isNaN(v));

    const validSpeeds = junctionObs
      .map((obs) => obs.averageSpeedKmh)
      .filter((v): v is number => v !== null && !Number.isNaN(v));

    const averageCongestionIndex =
      validCongestion.length > 0
        ? Number(
            (
              validCongestion.reduce((sum, v) => sum + v, 0) /
              validCongestion.length
            ).toFixed(2)
          )
        : null;

    const averageSpeedKmh =
      validSpeeds.length > 0
        ? Number(
            (
              validSpeeds.reduce((sum, v) => sum + v, 0) / validSpeeds.length
            ).toFixed(1)
          )
        : null;

    return {
      junctionId: junction.id,
      code: junction.code,
      name: junction.name,
      corridor: junction.corridor,
      junctionType: junction.junctionType,
      laneCount: junction.laneCount,
      hourlyCapacityPcu: junction.hourlyCapacityPcu,
      observedVehicles,
      percentageOfTotal: computePercentage(observedVehicles, totalAcrossJunctions),
      observationCount: junctionObs.length,
      averageCongestionIndex,
      averageSpeedKmh,
      congestionLevel: classifyCongestionLevel(averageCongestionIndex),
      observationPeriodLabel: observationPeriodRangeIst,
    };
  });
}

export function computeDashboardAnalytics(
  dataset: DashboardAnalyticsDataset,
  filters: ObservationFilterState
): ComputedDashboardAnalytics {
  const scopedJunctions =
    filters.junctionId === "all"
      ? dataset.junctions
      : dataset.junctions.filter((j) => j.id === filters.junctionId);

  const scopedJunctionIds = new Set(scopedJunctions.map((j) => j.id));

  const {
    filteredObservations,
    observationPeriodRangeIst,
    selectedWindowLabel,
  } = filterObservationsByWindow(
    dataset.observations,
    filters.windowId,
    scopedJunctionIds
  );

  const trendBuckets = aggregateTrendBuckets(
    filteredObservations,
    filters.intervalMinutes
  );

  const { items: vehicleDistribution, totalVehicles } =
    computeVehicleDistribution(filteredObservations);

  const junctionRows = buildJunctionRows(
    scopedJunctions,
    filteredObservations,
    observationPeriodRangeIst
  );

  junctionRows.sort((a, b) =>
    filters.junctionSort === "desc"
      ? b.observedVehicles - a.observedVehicles
      : a.observedVehicles - b.observedVehicles
  );

  const highCongestionJunctionsCount = junctionRows.filter(
    (r) => r.congestionLevel === "high" || r.congestionLevel === "severe"
  ).length;
  const moderateCongestionJunctionsCount = junctionRows.filter(
    (r) => r.congestionLevel === "moderate"
  ).length;
  const lowCongestionJunctionsCount = junctionRows.filter(
    (r) => r.congestionLevel === "low"
  ).length;
  const unknownCongestionJunctionsCount = junctionRows.filter(
    (r) => r.congestionLevel === null
  ).length;

  let forecast30MinVehicles: number | null = null;
  if (
    dataset.forecast.availability === "illustrative" &&
    filteredObservations.length > 0
  ) {
    let sum = 0;
    let hasValue = false;
    for (const j of scopedJunctions) {
      const val = dataset.forecast.predictedVehiclesByJunction[j.id];
      if (typeof val === "number") {
        sum += val;
        hasValue = true;
      }
    }
    forecast30MinVehicles = hasValue ? sum : null;
  }

  const totalReconciledTrendVehicles = trendBuckets.reduce(
    (sum, bucket) => sum + bucket.totalVehicles,
    0
  );

  const selectedJunctionLabel =
    filters.junctionId === "all"
      ? `All ${scopedJunctions.length} Demo Junctions`
      : scopedJunctions[0]?.name ?? "Selected Junction";

  return {
    summary: {
      totalObservedVehicles: totalVehicles,
      monitoredJunctionsCount: scopedJunctions.length,
      highCongestionJunctionsCount,
      moderateCongestionJunctionsCount,
      lowCongestionJunctionsCount,
      unknownCongestionJunctionsCount,
      forecast30MinVehicles,
      forecastAvailability:
        forecast30MinVehicles !== null ? "illustrative" : "unavailable",
    },
    trendBuckets,
    vehicleDistribution,
    junctionRows,
    selectedJunctionLabel,
    selectedWindowLabel,
    observationPeriodRangeIst,
    totalReconciledCategoryVehicles: totalVehicles,
    totalReconciledTrendVehicles,
  };
}

function summarizeTurningCounts(
  observations: readonly ObservationIntervalRecord[]
) {
  let left = 0;
  let straight = 0;
  let right = 0;

  for (const obs of observations) {
    if (!obs.turningMovements) continue;
    left += obs.turningMovements.left;
    straight += obs.turningMovements.straight;
    right += obs.turningMovements.right;
  }

  const totalClassified = left + straight + right;
  return {
    left,
    straight,
    right,
    totalClassified,
    leftShare: computePercentage(left, totalClassified),
    straightShare: computePercentage(straight, totalClassified),
    rightShare: computePercentage(right, totalClassified),
  };
}

export function computeJunctionMonitoringView(
  dataset: DashboardAnalyticsDataset,
  filters: JunctionMonitoringFilterState
): ComputedJunctionMonitoringView {
  const { filteredObservations, observationPeriodRangeIst } =
    filterObservationsByWindow(dataset.observations, filters.windowId);

  const allRows = buildJunctionRows(
    dataset.junctions,
    filteredObservations,
    observationPeriodRangeIst
  );

  const normalizedQuery = filters.searchQuery.trim().toLowerCase();

  const filteredRows = allRows.filter((row) => {
    if (normalizedQuery) {
      const matchesText =
        row.name.toLowerCase().includes(normalizedQuery) ||
        row.code.toLowerCase().includes(normalizedQuery) ||
        row.corridor.toLowerCase().includes(normalizedQuery);
      if (!matchesText) return false;
    }

    if (filters.congestionFilter !== "all") {
      if (filters.congestionFilter === "unclassified") {
        if (row.congestionLevel !== null) return false;
      } else if (row.congestionLevel !== filters.congestionFilter) {
        return false;
      }
    }

    return true;
  });

  // Recompute percentageOfTotal relative to filtered scope
  const filteredTotalVehicles = filteredRows.reduce(
    (sum, r) => sum + r.observedVehicles,
    0
  );

  const scopedRows = filteredRows.map((row) => ({
    ...row,
    percentageOfTotal: computePercentage(
      row.observedVehicles,
      filteredTotalVehicles
    ),
  }));

  scopedRows.sort((a, b) => {
    if (filters.sortBy === "name") {
      return filters.sortOrder === "asc"
        ? a.name.localeCompare(b.name)
        : b.name.localeCompare(a.name);
    }
    return filters.sortOrder === "desc"
      ? b.observedVehicles - a.observedVehicles
      : a.observedVehicles - b.observedVehicles;
  });

  const highestVolumeJunction =
    scopedRows.length > 0
      ? scopedRows.reduce((max, row) =>
          row.observedVehicles > max.observedVehicles ? row : max
        )
      : null;

  const highCongestionJunctionsCount = scopedRows.filter(
    (r) => r.congestionLevel === "high" || r.congestionLevel === "severe"
  ).length;
  const unclassifiedCount = scopedRows.filter(
    (r) => r.congestionLevel === null
  ).length;

  const countFor = (level: CongestionLevel) =>
    scopedRows.filter((r) => r.congestionLevel === level).length;

  const totalJunctions = scopedRows.length;
  const rawDist: CongestionDistributionItem[] = [
    {
      key: "low",
      label: "Low",
      count: countFor("low"),
      percentageShare: computePercentage(countFor("low"), totalJunctions),
      color: "#16A34A",
    },
    {
      key: "moderate",
      label: "Moderate",
      count: countFor("moderate"),
      percentageShare: computePercentage(countFor("moderate"), totalJunctions),
      color: "#D97706",
    },
    {
      key: "high",
      label: "High",
      count: countFor("high"),
      percentageShare: computePercentage(countFor("high"), totalJunctions),
      color: "#DC2626",
    },
    {
      key: "severe",
      label: "Severe",
      count: countFor("severe"),
      percentageShare: computePercentage(countFor("severe"), totalJunctions),
      color: "#B91C1C",
    },
    {
      key: "unclassified",
      label: "Unclassified",
      count: countFor(null),
      percentageShare: computePercentage(countFor(null), totalJunctions),
      color: "#94A3B8",
    },
  ];

  // Show core tiers + any severe/unclassified only if present so the summary stays crisp
  const congestionDistribution = rawDist.filter(
    (item) =>
      item.key === "low" ||
      item.key === "moderate" ||
      item.key === "high" ||
      item.count > 0
  );

  const selectedJunctionRow =
    scopedRows.find((r) => r.junctionId === filters.selectedJunctionId) ??
    scopedRows[0] ??
    null;

  let selectedDetail: JunctionDetailView | null = null;
  if (selectedJunctionRow) {
    const junctionObservations = filteredObservations.filter(
      (obs) => obs.junctionId === selectedJunctionRow.junctionId
    );
    const { items: vehicleDistribution } =
      computeVehicleDistribution(junctionObservations);

    selectedDetail = {
      junction: selectedJunctionRow,
      trendBuckets: aggregateTrendBuckets(
        junctionObservations,
        filters.intervalMinutes
      ),
      vehicleDistribution,
      turningSummary: summarizeTurningCounts(junctionObservations),
    };
  }

  return {
    summary: {
      monitoredJunctionsCount: scopedRows.length,
      totalObservedVehicles: filteredTotalVehicles,
      highestVolumeJunction,
      highCongestionJunctionsCount,
      unclassifiedCount,
    },
    congestionDistribution,
    rows: scopedRows,
    selectedDetail,
    observationPeriodRangeIst,
  };
}

export function computeTurningPatternsView(
  dataset: DashboardAnalyticsDataset,
  filters: TurningPatternsFilterState
): ComputedTurningPatternsView {
  const scopedJunctions =
    filters.junctionId === "all"
      ? dataset.junctions
      : dataset.junctions.filter((j) => j.id === filters.junctionId);

  const scopedJunctionIds = new Set(scopedJunctions.map((j) => j.id));

  const { filteredObservations, observationPeriodRangeIst } =
    filterObservationsByWindow(
      dataset.observations,
      filters.windowId,
      scopedJunctionIds
    );

  const totalObservedVehicles = filteredObservations.reduce(
    (sum, obs) => sum + sumVehicleCategories(obs.vehicleCategoryTotals),
    0
  );

  const totals = summarizeTurningCounts(filteredObservations);
  const unclassifiedVehicles = Math.max(
    0,
    totalObservedVehicles - totals.totalClassified
  );

  const directions: TurningDirectionSummary[] = [
    {
      direction: "left",
      label: "Left Turns",
      count: totals.left,
      percentageShare: totals.leftShare,
      color: "#0284C7",
    },
    {
      direction: "straight",
      label: "Straight Movements",
      count: totals.straight,
      percentageShare: totals.straightShare,
      color: "#FF6B00",
    },
    {
      direction: "right",
      label: "Right Turns",
      count: totals.right,
      percentageShare: totals.rightShare,
      color: "#7C3AED",
    },
  ];

  const byJunction: JunctionTurningRow[] = scopedJunctions.map((junction) => {
    const jObs = filteredObservations.filter(
      (obs) => obs.junctionId === junction.id
    );
    const jSummary = summarizeTurningCounts(jObs);
    return {
      junctionId: junction.id,
      code: junction.code,
      name: junction.name,
      corridor: junction.corridor,
      junctionType: junction.junctionType,
      left: jSummary.left,
      straight: jSummary.straight,
      right: jSummary.right,
      totalClassified: jSummary.totalClassified,
      leftShare: jSummary.leftShare,
      straightShare: jSummary.straightShare,
      rightShare: jSummary.rightShare,
    };
  });

  byJunction.sort((a, b) => {
    if (filters.sortBy === "name") {
      return filters.sortOrder === "asc"
        ? a.name.localeCompare(b.name)
        : b.name.localeCompare(a.name);
    }
    const key =
      filters.sortBy === "left"
        ? "left"
        : filters.sortBy === "straight"
          ? "straight"
          : filters.sortBy === "right"
            ? "right"
            : "totalClassified";
    return filters.sortOrder === "desc" ? b[key] - a[key] : a[key] - b[key];
  });

  const selectedJunctionLabel =
    filters.junctionId === "all"
      ? `All ${scopedJunctions.length} Demo Junctions`
      : scopedJunctions[0]?.name ?? "Selected Junction";

  return {
    summary: {
      totalObservedVehicles,
      totalClassifiedMovements: totals.totalClassified,
      unclassifiedVehicles,
      leftCount: totals.left,
      leftShare: totals.leftShare,
      straightCount: totals.straight,
      straightShare: totals.straightShare,
      rightCount: totals.right,
      rightShare: totals.rightShare,
    },
    directions,
    byJunction,
    selectedJunctionLabel,
    observationPeriodRangeIst,
    categoryCrossClassificationSupported: false,
  };
}

// ---------------------------------------------------------------------------
// FE-04: Historical Traffic Analytics Transformations & Validations
// ---------------------------------------------------------------------------

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
});

const IST_FULL_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const IST_HOUR_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  hour12: false,
});

const DATE_YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_HISTORICAL_INTERVALS = new Set([15, 30, 60, 1440]);
const MAX_HISTORICAL_DAYS = 31;
const HISTORICAL_PAGE_SIZE = 10;

export function formatIstDateKey(utcIso: string): string {
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  return IST_DATE_FORMATTER.format(d);
}

export function formatIstShortDate(utcIso: string): string {
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return "--";
  return IST_SHORT_DATE_FORMATTER.format(d);
}

export function formatIstFullDate(utcIso: string): string {
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return "--";
  return IST_FULL_DATE_FORMATTER.format(d);
}

function getIstHourNumber(utcIso: string): number {
  const raw = IST_HOUR_FORMATTER.format(new Date(utcIso));
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed % 24 : 0;
}

function parseIstDayStartMs(dateStr: string): number {
  return Date.parse(`${dateStr}T00:00:00.000+05:30`);
}

function addIstDays(dateStr: string, deltaDays: number): string {
  const ms = parseIstDayStartMs(dateStr) + deltaDays * 24 * 60 * 60 * 1000;
  return IST_DATE_FORMATTER.format(new Date(ms));
}

export function validateHistoricalFilters(
  filters: Pick<
    HistoricalFilterState,
    "startDateIst" | "endDateIst" | "intervalMinutes" | "junctionId"
  >,
  archive: HistoricalDatasetArchive
): HistoricalValidationResult {
  if (
    !DATE_YYYY_MM_DD.test(filters.startDateIst) ||
    !DATE_YYYY_MM_DD.test(filters.endDateIst)
  ) {
    return {
      valid: false,
      errorCode: "INVALID_DATE_FORMAT",
      errorMessage: "Start and end dates must use valid YYYY-MM-DD format.",
      daySpan: 0,
    };
  }

  const startMs = parseIstDayStartMs(filters.startDateIst);
  const endMs = parseIstDayStartMs(filters.endDateIst);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return {
      valid: false,
      errorCode: "INVALID_DATE_FORMAT",
      errorMessage: "Selected dates could not be parsed.",
      daySpan: 0,
    };
  }

  if (endMs < startMs) {
    return {
      valid: false,
      errorCode: "INVALID_DATE_RANGE",
      errorMessage: "End date must be on or after the start date.",
      daySpan: 0,
    };
  }

  const daySpan = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
  if (daySpan > MAX_HISTORICAL_DAYS) {
    return {
      valid: false,
      errorCode: "DATE_RANGE_TOO_LARGE",
      errorMessage: `Requested range (${daySpan} days) exceeds the 31-day maximum backend query window.`,
      daySpan,
    };
  }

  if (
    !ALLOWED_HISTORICAL_INTERVALS.has(filters.intervalMinutes) ||
    filters.intervalMinutes < archive.storedIntervalMinutes
  ) {
    return {
      valid: false,
      errorCode: "UNSUPPORTED_AGGREGATION_INTERVAL",
      errorMessage: `Interval (${filters.intervalMinutes} min) must be 15, 30, 60, or 1440 min and not finer than ${archive.storedIntervalMinutes}-min stored observations.`,
      daySpan,
    };
  }

  if (
    filters.junctionId !== "all" &&
    !archive.junctions.some((j) => j.id === filters.junctionId)
  ) {
    return {
      valid: false,
      errorCode: "INVALID_JUNCTION",
      errorMessage: "Selected junction does not exist in the demo network.",
      daySpan,
    };
  }

  return {
    valid: true,
    errorCode: null,
    errorMessage: null,
    daySpan,
  };
}

function getObservationCountForCategory(
  obs: ObservationIntervalRecord,
  categoryCode: "all" | VehicleCategoryCode
): number {
  if (categoryCode === "all") {
    return sumVehicleCategories(obs.vehicleCategoryTotals);
  }
  return obs.vehicleCategoryTotals[categoryCode] ?? 0;
}

function getCategoryTotalsForFilter(
  obs: ObservationIntervalRecord,
  categoryCode: "all" | VehicleCategoryCode
): Record<VehicleCategoryCode, number> {
  if (categoryCode === "all") {
    return obs.vehicleCategoryTotals;
  }
  const empty = createEmptyCategoryTotals();
  empty[categoryCode] = obs.vehicleCategoryTotals[categoryCode] ?? 0;
  return empty;
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

function computeHistoricalBucketKey(
  intervalStartIso: string,
  intervalMinutes: HistoricalFilterState["intervalMinutes"]
): { bucketStart: string; bucketEnd: string; istDateKey: string } {
  if (intervalMinutes === 1440) {
    const istDateKey = formatIstDateKey(intervalStartIso);
    const startMs = parseIstDayStartMs(istDateKey);
    const endMs = startMs + 24 * 60 * 60 * 1000;
    return {
      bucketStart: new Date(startMs).toISOString(),
      bucketEnd: new Date(endMs).toISOString(),
      istDateKey,
    };
  }
  const utcMs = new Date(intervalStartIso).getTime();
  const istMs = utcMs + IST_OFFSET_MS;
  const sizeMs = intervalMinutes * 60 * 1000;
  const startUtcMs = Math.floor(istMs / sizeMs) * sizeMs - IST_OFFSET_MS;
  const bucketStart = new Date(startUtcMs).toISOString();
  return {
    bucketStart,
    bucketEnd: new Date(startUtcMs + sizeMs).toISOString(),
    istDateKey: formatIstDateKey(bucketStart),
  };
}

export function computeHistoricalAnalyticsView(
  archive: HistoricalDatasetArchive,
  filters: HistoricalFilterState
): ComputedHistoricalAnalyticsView {
  const validation = validateHistoricalFilters(filters, archive);

  const scopedJunctions =
    filters.junctionId === "all"
      ? archive.junctions
      : archive.junctions.filter((j) => j.id === filters.junctionId);

  const selectedJunctionLabel =
    filters.junctionId === "all"
      ? `All ${scopedJunctions.length} Demo Junctions`
      : scopedJunctions[0]?.name ?? "Selected Junction";

  const selectedCategoryLabel =
    filters.categoryCode === "all"
      ? "All 7 Vehicle Classes"
      : VEHICLE_CATEGORIES.find((c) => c.code === filters.categoryCode)?.name ??
        filters.categoryCode;

  if (!validation.valid) {
    return {
      validation,
      summary: {
        totalObservedVehicles: 0,
        averageVehiclesPerInterval: 0,
        intervalCount: 0,
        observedDaysCount: 0,
        busiestPeriodLabel: null,
        busiestPeriodVehicles: 0,
        highestVolumeJunction: null,
      },
      trendPoints: [],
      peakHours: [],
      isSingleDayView: false,
      comparisonSeries: { columns: [], activeJunctionIds: [] },
      heatmap: { columns: [], rows: [], hasCongestionData: false },
      periodComparison: {
        status: "insufficient_data",
        reason: validation.errorMessage,
        currentLabel: "",
        previousLabel: "",
        currentVehicles: 0,
        previousVehicles: 0,
        absoluteDelta: 0,
        percentageDelta: null,
        currentCoveragePct: 0,
        previousCoveragePct: 0,
      },
      insights: [],
      table: { rows: [], totalRows: 0, totalPages: 1, currentPage: 1 },
      selectedScopeLabel: selectedJunctionLabel,
      selectedCategoryLabel,
    };
  }

  const scopedJunctionIds = new Set(scopedJunctions.map((j) => j.id));
  const rangeStartMs = parseIstDayStartMs(filters.startDateIst);
  const rangeEndMs = parseIstDayStartMs(addIstDays(filters.endDateIst, 1));
  const isSingleDayView = validation.daySpan === 1;

  const filteredObservations = archive.observations.filter((obs) => {
    if (!scopedJunctionIds.has(obs.junctionId)) return false;
    const obsStartMs = new Date(obs.intervalStart).getTime();
    const obsEndMs = new Date(obs.intervalEnd).getTime();
    return obsStartMs >= rangeStartMs && obsEndMs <= rangeEndMs;
  });

  // 1. Trend buckets
  const bucketMap = new Map<
    string,
    {
      bucketStart: string;
      bucketEnd: string;
      istDateKey: string;
      totalVehicles: number;
      observationCount: number;
      congestionSum: number;
      congestionCount: number;
      vehicleCategoryTotals: Record<VehicleCategoryCode, number>;
    }
  >();

  const observedDateKeys = new Set<string>();

  for (const obs of filteredObservations) {
    observedDateKeys.add(formatIstDateKey(obs.intervalStart));
    const { bucketStart, bucketEnd, istDateKey } = computeHistoricalBucketKey(
      obs.intervalStart,
      filters.intervalMinutes
    );

    let entry = bucketMap.get(bucketStart);
    if (!entry) {
      entry = {
        bucketStart,
        bucketEnd,
        istDateKey,
        totalVehicles: 0,
        observationCount: 0,
        congestionSum: 0,
        congestionCount: 0,
        vehicleCategoryTotals: createEmptyCategoryTotals(),
      };
      bucketMap.set(bucketStart, entry);
    }

    const count = getObservationCountForCategory(obs, filters.categoryCode);
    entry.totalVehicles += count;
    entry.observationCount += 1;
    if (obs.congestionIndex !== null && !Number.isNaN(obs.congestionIndex)) {
      entry.congestionSum += obs.congestionIndex;
      entry.congestionCount += 1;
    }
    addCategoryTotals(
      entry.vehicleCategoryTotals,
      getCategoryTotalsForFilter(obs, filters.categoryCode)
    );
  }

  const trendPoints: HistoricalTrendPoint[] = Array.from(bucketMap.values())
    .sort((a, b) => Date.parse(a.bucketStart) - Date.parse(b.bucketStart))
    .map((b) => {
      const shortDate = formatIstShortDate(b.bucketStart);
      const timeLabel = formatIstTime(b.bucketStart);
      const labelIst =
        filters.intervalMinutes === 1440
          ? shortDate
          : isSingleDayView
            ? timeLabel
            : `${shortDate} ${timeLabel}`;
      const fullLabelIst =
        filters.intervalMinutes === 1440
          ? `${formatIstFullDate(b.bucketStart)} (IST)`
          : `${shortDate}, ${formatIstRange(b.bucketStart, b.bucketEnd)}`;

      return {
        bucketStart: b.bucketStart,
        bucketEnd: b.bucketEnd,
        labelIst,
        fullLabelIst,
        totalVehicles: b.totalVehicles,
        observationCount: b.observationCount,
        averageCongestionIndex:
          b.congestionCount > 0
            ? Number((b.congestionSum / b.congestionCount).toFixed(2))
            : null,
        vehicleCategoryTotals: b.vehicleCategoryTotals,
      };
    });

  const totalObservedVehicles = trendPoints.reduce(
    (sum, p) => sum + p.totalVehicles,
    0
  );
  const averageVehiclesPerInterval =
    trendPoints.length > 0
      ? Math.round(totalObservedVehicles / trendPoints.length)
      : 0;

  const busiestPoint =
    trendPoints.length > 0
      ? trendPoints.reduce((max, p) =>
          p.totalVehicles > max.totalVehicles ? p : max
        )
      : null;

  // 2. Junction volume ranking in scope
  const junctionTotalsMap = new Map<string, number>();
  for (const obs of filteredObservations) {
    const prev = junctionTotalsMap.get(obs.junctionId) ?? 0;
    junctionTotalsMap.set(
      obs.junctionId,
      prev + getObservationCountForCategory(obs, filters.categoryCode)
    );
  }

  let highestVolumeJunction: ComputedHistoricalAnalyticsView["summary"]["highestVolumeJunction"] =
    null;
  for (const j of scopedJunctions) {
    const vehicles = junctionTotalsMap.get(j.id) ?? 0;
    if (
      filteredObservations.length > 0 &&
      (!highestVolumeJunction || vehicles > highestVolumeJunction.vehicles)
    ) {
      highestVolumeJunction = {
        junctionId: j.id,
        code: j.code,
        name: j.name,
        vehicles,
      };
    }
  }

  // 3. Peak-Hour Analysis (grouped by IST hour 0..23)
  const hourBuckets = new Map<
    number,
    { totalVehicles: number; dayKeys: Set<string> }
  >();
  for (const obs of filteredObservations) {
    const hr = getIstHourNumber(obs.intervalStart);
    const dk = formatIstDateKey(obs.intervalStart);
    let slot = hourBuckets.get(hr);
    if (!slot) {
      slot = { totalVehicles: 0, dayKeys: new Set<string>() };
      hourBuckets.set(hr, slot);
    }
    slot.totalVehicles += getObservationCountForCategory(
      obs,
      filters.categoryCode
    );
    slot.dayKeys.add(dk);
  }

  const peakHours: PeakHourSlot[] = Array.from(hourBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hourIst, data]) => {
      const daysCount = Math.max(1, data.dayKeys.size);
      return {
        hourIst,
        hourLabel: `${String(hourIst).padStart(2, "0")}:00`,
        totalVehicles: data.totalVehicles,
        averageVehiclesPerDay: Math.round(data.totalVehicles / daysCount),
        observedDaysCount: data.dayKeys.size,
      };
    });

  // 4. Junction Trend Comparison (multi-series aligned to trendPoints)
  const activeJunctionIds =
    filters.junctionId !== "all"
      ? [filters.junctionId]
      : filters.comparisonJunctionIds.filter((id) =>
          archive.junctions.some((j) => j.id === id)
        );

  const comparisonMap = new Map<string, Record<string, number>>();
  for (const obs of filteredObservations) {
    if (!activeJunctionIds.includes(obs.junctionId)) continue;
    const { bucketStart } = computeHistoricalBucketKey(
      obs.intervalStart,
      filters.intervalMinutes
    );
    let rec = comparisonMap.get(bucketStart);
    if (!rec) {
      rec = {};
      comparisonMap.set(bucketStart, rec);
    }
    rec[obs.junctionId] =
      (rec[obs.junctionId] ?? 0) +
      getObservationCountForCategory(obs, filters.categoryCode);
  }

  const comparisonColumns: JunctionComparisonSeriesPoint[] = trendPoints.map(
    (tp) => {
      const bucketVals = comparisonMap.get(tp.bucketStart) ?? {};
      const valuesByJunction: Record<string, number | null> = {};
      for (const jId of activeJunctionIds) {
        valuesByJunction[jId] =
          bucketVals[jId] !== undefined ? bucketVals[jId] : null;
      }
      return {
        bucketStart: tp.bucketStart,
        labelIst: tp.labelIst,
        fullLabelIst: tp.fullLabelIst,
        valuesByJunction,
      };
    }
  );

  // 5. Congestion History Heatmap
  const useDailyColumns = validation.daySpan > 2;
  const heatmapColumnsMap = new Map<string, CongestionHeatmapColumn>();
  const heatmapCellAcc = new Map<
    string,
    { cSum: number; cCount: number; vehicles: number; obsCount: number }
  >();

  for (const obs of filteredObservations) {
    let colKey: string;
    let colLabel: string;
    let colFullLabel: string;

    if (useDailyColumns) {
      colKey = formatIstDateKey(obs.intervalStart);
      colLabel = formatIstShortDate(obs.intervalStart);
      colFullLabel = formatIstFullDate(obs.intervalStart);
    } else {
      const hr = getIstHourNumber(obs.intervalStart);
      const blockStart = Math.floor(hr / 2) * 2;
      const blockEnd = blockStart + 2;
      const dk = formatIstDateKey(obs.intervalStart);
      const shortDate = formatIstShortDate(obs.intervalStart);
      colKey = `${dk}-h${String(blockStart).padStart(2, "0")}`;
      colLabel = isSingleDayView
        ? `${String(blockStart).padStart(2, "0")}–${String(blockEnd).padStart(2, "0")}`
        : `${shortDate} ${String(blockStart).padStart(2, "0")}h`;
      colFullLabel = `${shortDate}, ${String(blockStart).padStart(2, "0")}:00–${String(blockEnd).padStart(2, "0")}:00 IST`;
    }

    if (!heatmapColumnsMap.has(colKey)) {
      heatmapColumnsMap.set(colKey, {
        key: colKey,
        label: colLabel,
        fullLabel: colFullLabel,
      });
    }

    const cellKey = `${obs.junctionId}|${colKey}`;
    let acc = heatmapCellAcc.get(cellKey);
    if (!acc) {
      acc = { cSum: 0, cCount: 0, vehicles: 0, obsCount: 0 };
      heatmapCellAcc.set(cellKey, acc);
    }
    acc.obsCount += 1;
    acc.vehicles += getObservationCountForCategory(obs, filters.categoryCode);
    if (obs.congestionIndex !== null && !Number.isNaN(obs.congestionIndex)) {
      acc.cSum += obs.congestionIndex;
      acc.cCount += 1;
    }
  }

  const heatmapColumns = Array.from(heatmapColumnsMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key)
  );
  let hasCongestionData = false;

  const heatmapRows: CongestionHeatmapRow[] = scopedJunctions.map((j) => {
    const cells: CongestionHeatmapCell[] = heatmapColumns.map((col) => {
      const acc = heatmapCellAcc.get(`${j.id}|${col.key}`);
      const avgIdx =
        acc && acc.cCount > 0
          ? Number((acc.cSum / acc.cCount).toFixed(2))
          : null;
      if (avgIdx !== null) hasCongestionData = true;
      return {
        columnKey: col.key,
        junctionId: j.id,
        averageCongestionIndex: avgIdx,
        congestionLevel: classifyCongestionLevel(avgIdx),
        observedVehicles: acc?.vehicles ?? 0,
        observationCount: acc?.obsCount ?? 0,
      };
    });
    return {
      junctionId: j.id,
      code: j.code,
      name: j.name,
      cells,
    };
  });

  // 6. Historical Period Comparison (equivalent preceding daySpan)
  const prevEndDateIst = addIstDays(filters.startDateIst, -1);
  const prevStartDateIst = addIstDays(
    filters.startDateIst,
    -validation.daySpan
  );
  const prevStartMs = parseIstDayStartMs(prevStartDateIst);
  const prevEndMs = parseIstDayStartMs(addIstDays(prevEndDateIst, 1));

  const prevObservations = archive.observations.filter((obs) => {
    if (!scopedJunctionIds.has(obs.junctionId)) return false;
    const obsStartMs = new Date(obs.intervalStart).getTime();
    const obsEndMs = new Date(obs.intervalEnd).getTime();
    return obsStartMs >= prevStartMs && obsEndMs <= prevEndMs;
  });

  const expectedObsCount = Math.max(
    1,
    validation.daySpan *
      ((24 * 60) / archive.storedIntervalMinutes) *
      scopedJunctions.length
  );
  const currentCoveragePct = Number(
    Math.min(
      100,
      (filteredObservations.length / expectedObsCount) * 100
    ).toFixed(1)
  );
  const previousCoveragePct = Number(
    Math.min(100, (prevObservations.length / expectedObsCount) * 100).toFixed(1)
  );

  const currentRangeLabel =
    filters.startDateIst === filters.endDateIst
      ? formatIstFullDate(new Date(rangeStartMs).toISOString())
      : `${formatIstShortDate(new Date(rangeStartMs).toISOString())} – ${formatIstShortDate(new Date(parseIstDayStartMs(filters.endDateIst)).toISOString())}`;

  const prevRangeLabel =
    prevStartDateIst === prevEndDateIst
      ? formatIstFullDate(new Date(prevStartMs).toISOString())
      : `${formatIstShortDate(new Date(prevStartMs).toISOString())} – ${formatIstShortDate(new Date(parseIstDayStartMs(prevEndDateIst)).toISOString())}`;

  const previousVehicles = prevObservations.reduce(
    (sum, obs) => sum + getObservationCountForCategory(obs, filters.categoryCode),
    0
  );

  let periodComparison: HistoricalPeriodComparison;
  if (currentCoveragePct < 50 || previousCoveragePct < 50) {
    periodComparison = {
      status: "insufficient_data",
      reason:
        previousCoveragePct === 0
          ? `No preceding observations exist in the archive for ${prevRangeLabel} (archive begins ${archive.availableStartDateIst}).`
          : `Insufficient observation coverage to compare periods fairly (current ${currentCoveragePct}%, preceding ${previousCoveragePct}%).`,
      currentLabel: currentRangeLabel,
      previousLabel: prevRangeLabel,
      currentVehicles: totalObservedVehicles,
      previousVehicles,
      absoluteDelta: 0,
      percentageDelta: null,
      currentCoveragePct,
      previousCoveragePct,
    };
  } else {
    const absoluteDelta = totalObservedVehicles - previousVehicles;
    const percentageDelta =
      previousVehicles > 0
        ? Number(((absoluteDelta / previousVehicles) * 100).toFixed(1))
        : null;
    periodComparison = {
      status: "available",
      reason: null,
      currentLabel: currentRangeLabel,
      previousLabel: prevRangeLabel,
      currentVehicles: totalObservedVehicles,
      previousVehicles,
      absoluteDelta,
      percentageDelta,
      currentCoveragePct,
      previousCoveragePct,
    };
  }

  // 7. Deterministic Analytical Insights (never LLM-generated)
  const insights: HistoricalInsightItem[] = [];
  if (busiestPoint) {
    insights.push({
      id: "busiest-period",
      label: "Busiest Observed Period",
      value: busiestPoint.fullLabelIst,
      detail: `${busiestPoint.totalVehicles.toLocaleString("en-US")} vehicles observed in peak ${filters.intervalMinutes}-min bucket.`,
    });
  }
  if (highestVolumeJunction) {
    insights.push({
      id: "highest-junction",
      label: "Highest-Volume Junction",
      value: `${highestVolumeJunction.name} (${highestVolumeJunction.code})`,
      detail: `${highestVolumeJunction.vehicles.toLocaleString("en-US")} vehicles across the selected window.`,
    });
  }

  // Dominant vehicle class from filtered observations
  const categorySums = createEmptyCategoryTotals();
  for (const obs of filteredObservations) {
    addCategoryTotals(
      categorySums,
      getCategoryTotalsForFilter(obs, filters.categoryCode)
    );
  }
  const sortedCats = VEHICLE_CATEGORIES.map((c) => ({
    ...c,
    total: categorySums[c.code],
  })).sort((a, b) => b.total - a.total);
  if (sortedCats[0] && totalObservedVehicles > 0) {
    const share = computePercentage(sortedCats[0].total, totalObservedVehicles);
    insights.push({
      id: "dominant-category",
      label: "Dominant Vehicle Category",
      value: sortedCats[0].name,
      detail: `${sortedCats[0].total.toLocaleString("en-US")} vehicles (${share.toFixed(1)}% of selected total).`,
    });
  }

  // Congestion distribution across filtered observations
  const tierCounts = { low: 0, moderate: 0, high: 0, severe: 0 };
  for (const obs of filteredObservations) {
    const lvl = classifyCongestionLevel(obs.congestionIndex);
    if (lvl) tierCounts[lvl] += 1;
  }
  const totalTierObs =
    tierCounts.low + tierCounts.moderate + tierCounts.high + tierCounts.severe;
  if (totalTierObs > 0) {
    insights.push({
      id: "congestion-split",
      label: "Observed Congestion Split",
      value: `${tierCounts.high + tierCounts.severe} High/Severe intervals`,
      detail: `${tierCounts.low} Low · ${tierCounts.moderate} Moderate · ${tierCounts.high} High · ${tierCounts.severe} Severe (15-min slots).`,
    });
  }

  if (periodComparison.status === "available") {
    const sign = periodComparison.absoluteDelta >= 0 ? "+" : "";
    const pctText =
      periodComparison.percentageDelta !== null
        ? ` (${sign}${periodComparison.percentageDelta.toFixed(1)}%)`
        : " (preceding total was 0)";
    insights.push({
      id: "period-delta",
      label: "Equivalent Period Comparison",
      value: `${sign}${periodComparison.absoluteDelta.toLocaleString("en-US")} vehicles${pctText}`,
      detail: `Compared ${periodComparison.currentLabel} vs. ${periodComparison.previousLabel}.`,
    });
  }

  // 8. Detailed Historical Observation Table (sorted & bounded pagination)
  const junctionById = new Map(archive.junctions.map((j) => [j.id, j]));
  const allTableRows: HistoricalObservationTableRow[] =
    filteredObservations.map((obs) => {
      const j = junctionById.get(obs.junctionId);
      const observedVehicles = getObservationCountForCategory(
        obs,
        filters.categoryCode
      );
      const catTotals = getCategoryTotalsForFilter(obs, filters.categoryCode);
      let dominantCategoryLabel = "—";
      let dominantCategoryCount = 0;
      for (const cat of VEHICLE_CATEGORIES) {
        if (catTotals[cat.code] > dominantCategoryCount) {
          dominantCategoryCount = catTotals[cat.code];
          dominantCategoryLabel = cat.shortName;
        }
      }

      return {
        observationId: obs.observationId,
        junctionId: obs.junctionId,
        junctionCode: j?.code ?? obs.junctionId,
        junctionName: j?.name ?? obs.junctionId,
        intervalStart: obs.intervalStart,
        intervalEnd: obs.intervalEnd,
        timestampLabelIst: `${formatIstShortDate(obs.intervalStart)}, ${formatIstRange(obs.intervalStart, obs.intervalEnd)}`,
        observedVehicles,
        dominantCategoryLabel,
        dominantCategoryCount,
        congestionIndex: obs.congestionIndex,
        congestionLevel: classifyCongestionLevel(obs.congestionIndex),
        intervalMinutes: 15,
      };
    });

  allTableRows.sort((a, b) => {
    if (filters.tableSortBy === "vehicles") {
      return filters.tableSortOrder === "desc"
        ? b.observedVehicles - a.observedVehicles
        : a.observedVehicles - b.observedVehicles;
    }
    const diff = Date.parse(a.intervalStart) - Date.parse(b.intervalStart);
    return filters.tableSortOrder === "desc" ? -diff : diff;
  });

  const totalRows = allTableRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / HISTORICAL_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, filters.tablePage), totalPages);
  const startOffset = (currentPage - 1) * HISTORICAL_PAGE_SIZE;
  const pagedRows = allTableRows.slice(
    startOffset,
    startOffset + HISTORICAL_PAGE_SIZE
  );

  return {
    validation,
    summary: {
      totalObservedVehicles,
      averageVehiclesPerInterval,
      intervalCount: trendPoints.length,
      observedDaysCount: observedDateKeys.size,
      busiestPeriodLabel: busiestPoint?.fullLabelIst ?? null,
      busiestPeriodVehicles: busiestPoint?.totalVehicles ?? 0,
      highestVolumeJunction,
    },
    trendPoints,
    peakHours,
    isSingleDayView,
    comparisonSeries: {
      columns: comparisonColumns,
      activeJunctionIds,
    },
    heatmap: {
      columns: heatmapColumns,
      rows: heatmapRows,
      hasCongestionData,
    },
    periodComparison,
    insights,
    table: {
      rows: pagedRows,
      totalRows,
      totalPages,
      currentPage,
    },
    selectedScopeLabel: selectedJunctionLabel,
    selectedCategoryLabel,
  };
}
