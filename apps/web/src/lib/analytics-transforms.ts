import {
  OBSERVATION_WINDOWS,
  VEHICLE_CATEGORIES,
} from "@/data/simulated-analytics";
import type {
  AggregationIntervalMinutes,
  ComputedDashboardAnalytics,
  ComputedJunctionMonitoringView,
  ComputedTurningPatternsView,
  CongestionDistributionItem,
  CongestionLevel,
  DashboardAnalyticsDataset,
  JunctionDetailView,
  JunctionMetadata,
  JunctionMonitoringFilterState,
  JunctionOverviewRow,
  JunctionTurningRow,
  ObservationFilterState,
  ObservationIntervalRecord,
  ObservationWindowId,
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
