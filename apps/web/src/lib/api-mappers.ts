import type {
  ApiCategoryDistributionItem,
  ApiJunctionCongestionSummary,
  ApiTrafficTrendBucket,
  ApiTurningBreakdown,
  JunctionDto,
  TurningMovementsAnalyticsDto,
} from "@/types/api";
import type {
  CongestionDistributionItem,
  CongestionLevel,
  JunctionMetadata,
  JunctionOverviewRow,
  JunctionTurningRow,
  SimulationProvenance,
  TrafficTrendBucket,
  TurningDirectionSummary,
  VehicleCategoryCode,
  VehicleCategoryDistributionItem,
} from "@/types/traffic";

export const CATEGORY_VISUAL_META: Record<
  VehicleCategoryCode,
  { color: string; shortName: string }
> = {
  car: { color: "#FF6B00", shortName: "Cars" },
  two_wheeler: { color: "#171717", shortName: "Two-wheelers" },
  three_wheeler: { color: "#0284C7", shortName: "Three-wheelers" },
  bus: { color: "#7C3AED", shortName: "Buses" },
  lcv: { color: "#D97706", shortName: "LCVs" },
  truck: { color: "#64748B", shortName: "Trucks" },
  bicycle: { color: "#16A34A", shortName: "Bicycles" },
};

const IST_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const IST_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatIstTime(utcIso: string | null | undefined): string {
  if (!utcIso) return "--:--";
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return IST_TIME_FORMATTER.format(date);
}

export function formatIstDateTime(utcIso: string | null | undefined): string {
  if (!utcIso) return "Unavailable";
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return "Unavailable";
  return `${IST_DATETIME_FORMATTER.format(date)} IST`;
}

export function formatIstRange(
  startIso: string | null | undefined,
  endIso: string | null | undefined
): string {
  if (!startIso || !endIso) return "No observations yet";
  const startDate = new Date(startIso);
  const endDate = new Date(endIso);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return "No observations yet";
  }
  const sameIstDay =
    startDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) ===
    endDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
  if (sameIstDay) {
    return `${formatIstTime(startIso)}–${formatIstTime(endIso)} IST`;
  }
  return `${formatIstDateTime(startIso)} – ${formatIstDateTime(endIso)}`;
}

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

export type LiveTimeWindowId =
  | "all"
  | "latest_12h"
  | "latest_6h"
  | "morning_peak"
  | "evening_peak";

export interface LiveTimeWindowOption {
  id: LiveTimeWindowId;
  label: string;
  description: string;
  start?: string;
  end?: string;
}

/**
 * Builds UTC query bounds relative to the live dataset range returned by the backend.
 */
export function buildLiveTimeWindowOptions(
  datasetStart: string | null | undefined,
  datasetEnd: string | null | undefined
): LiveTimeWindowOption[] {
  const options: LiveTimeWindowOption[] = [
    {
      id: "all",
      label: "All Stored Data",
      description: "Full active dataset window in Supabase",
    },
  ];

  if (!datasetStart || !datasetEnd) {
    return options;
  }

  const startMs = Date.parse(datasetStart);
  const endMs = Date.parse(datasetEnd);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return options;
  }

  const spanHours = (endMs - startMs) / (60 * 60 * 1000);
  if (spanHours > 12) {
    const winStart = new Date(endMs - 12 * 60 * 60 * 1000).toISOString();
    options.push({
      id: "latest_12h",
      label: "Latest 12 Hours",
      description: formatIstRange(winStart, datasetEnd),
      start: winStart,
      end: datasetEnd,
    });
  }
  if (spanHours > 6) {
    const winStart = new Date(endMs - 6 * 60 * 60 * 1000).toISOString();
    options.push({
      id: "latest_6h",
      label: "Latest 6 Hours",
      description: formatIstRange(winStart, datasetEnd),
      start: winStart,
      end: datasetEnd,
    });
  }

  // Morning Peak (07:00-11:00 IST = 01:30-05:30 UTC) and Evening Peak (17:00-21:00 IST = 11:30-15:30 UTC)
  // Compute against the anchor UTC date from datasetStart
  const anchorDayUtc = new Date(startMs).toISOString().slice(0, 10);
  const morningStart = `${anchorDayUtc}T01:30:00.000Z`;
  const morningEnd = `${anchorDayUtc}T05:30:00.000Z`;
  if (Date.parse(morningEnd) > startMs && Date.parse(morningStart) < endMs) {
    options.push({
      id: "morning_peak",
      label: "Morning Peak (07:00–11:00 IST)",
      description: "IST morning commuter peak window",
      start: morningStart,
      end: morningEnd,
    });
  }

  const eveningStart = `${anchorDayUtc}T11:30:00.000Z`;
  const eveningEnd = `${anchorDayUtc}T15:30:00.000Z`;
  if (Date.parse(eveningEnd) > startMs && Date.parse(eveningStart) < endMs) {
    options.push({
      id: "evening_peak",
      label: "Evening Peak (17:00–21:00 IST)",
      description: "IST evening commuter peak window",
      start: eveningStart,
      end: eveningEnd,
    });
  }

  return options;
}

export function buildLiveProvenance(options: {
  datasetStart?: string | null;
  datasetEnd?: string | null;
  intervalLabel?: string;
}): SimulationProvenance {
  const { datasetStart, datasetEnd, intervalLabel = "REST API · Live" } =
    options;
  return {
    isSimulated: true,
    dataSource: "simulated",
    modeLabel: "Simulated Dataset",
    regionLabel: "TrafficPulse Demo Network",
    observationIntervalLabel: intervalLabel,
    sampleObservationTimestamp:
      datasetStart && datasetEnd
        ? formatIstRange(datasetStart, datasetEnd)
        : "Awaiting simulated observations",
    sourceNote:
      "All traffic observations originate from synthetic demo records generated by the Express + Supabase simulation engine; forecasts represent statistical baseline estimates, not real Bengaluru authority telemetry.",
  };
}

export function mapJunctionDtoToMetadata(j: JunctionDto): JunctionMetadata {
  return {
    id: j.id,
    code: j.code,
    name: j.name,
    corridor: j.corridor ?? "Demo Corridor",
    city: j.city ?? "Demo Region",
    junctionType: j.junctionType ?? "signalized_4way",
    laneCount: j.laneCount ?? 4,
    hourlyCapacityPcu: j.hourlyCapacityPcu ?? 3200,
    isActive: j.isActive,
  };
}

export function mapTrendBucketDto(bucket: ApiTrafficTrendBucket): TrafficTrendBucket {
  return {
    bucketStart: bucket.bucketStart,
    bucketEnd: bucket.bucketEnd,
    labelIst: formatIstTime(bucket.bucketStart),
    rangeLabelIst: formatIstRange(bucket.bucketStart, bucket.bucketEnd),
    totalVehicles: bucket.totalVehicles,
    averageCongestionIndex: bucket.averageCongestionIndex,
    observationCount: bucket.observationCount,
    junctionCount: bucket.junctionCount,
    vehicleCategoryTotals: bucket.vehicleCategoryTotals,
  };
}

export function mapCategoryDistributionDtos(
  items: ApiCategoryDistributionItem[]
): VehicleCategoryDistributionItem[] {
  return items.map((cat) => {
    const meta = CATEGORY_VISUAL_META[cat.code] ?? {
      color: "#64748B",
      shortName: cat.name,
    };
    return {
      code: cat.code,
      name: cat.name,
      shortName: meta.shortName,
      displayOrder: cat.displayOrder,
      totalVehicles: cat.totalVehicles,
      percentageShare: cat.percentageShare,
      color: meta.color,
    };
  });
}

export function mapCongestionDistributionItems(levelDist: {
  low: number;
  moderate: number;
  high: number;
  severe: number;
}): CongestionDistributionItem[] {
  const total =
    levelDist.low + levelDist.moderate + levelDist.high + levelDist.severe;
  const pct = (count: number) =>
    total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;

  return [
    {
      key: "low",
      label: "Low",
      count: levelDist.low,
      percentageShare: pct(levelDist.low),
      color: "#16A34A",
    },
    {
      key: "moderate",
      label: "Moderate",
      count: levelDist.moderate,
      percentageShare: pct(levelDist.moderate),
      color: "#D97706",
    },
    {
      key: "high",
      label: "High",
      count: levelDist.high,
      percentageShare: pct(levelDist.high),
      color: "#DC2626",
    },
    {
      key: "severe",
      label: "Severe",
      count: levelDist.severe,
      percentageShare: pct(levelDist.severe),
      color: "#991B1B",
    },
  ];
}

export function mapJunctionCongestionSummaryToOverviewRow(options: {
  junction: JunctionDto;
  congestion?: ApiJunctionCongestionSummary | null;
  observedVehicles: number;
  totalScopeVehicles: number;
  averageSpeedKmh?: number | null;
  observationPeriodLabel: string;
}): JunctionOverviewRow {
  const {
    junction,
    congestion,
    observedVehicles,
    totalScopeVehicles,
    averageSpeedKmh = null,
    observationPeriodLabel,
  } = options;
  const avgIdx = congestion?.averageCongestionIndex ?? null;
  const percentageOfTotal =
    totalScopeVehicles > 0
      ? Number(((observedVehicles / totalScopeVehicles) * 100).toFixed(1))
      : 0;

  return {
    junctionId: junction.id,
    code: junction.code,
    name: junction.name,
    corridor: junction.corridor ?? "Demo Corridor",
    junctionType: junction.junctionType ?? "signalized_4way",
    laneCount: junction.laneCount ?? 4,
    hourlyCapacityPcu: junction.hourlyCapacityPcu ?? 3200,
    observedVehicles,
    observationCount: congestion?.observationCount ?? 0,
    percentageOfTotal,
    averageCongestionIndex: avgIdx,
    averageSpeedKmh,
    congestionLevel: congestion?.averageCongestionLevel ?? classifyCongestionLevel(avgIdx),
    observationPeriodLabel,
  };
}

export function mapTurningBreakdownToDirections(
  totals: ApiTurningBreakdown
): TurningDirectionSummary[] {
  return [
    {
      direction: "left",
      label: "Left Turn",
      count: totals.left.count,
      percentageShare: totals.left.percentageShare,
      color: "#0284C7",
    },
    {
      direction: "straight",
      label: "Straight Through",
      count: totals.straight.count,
      percentageShare: totals.straight.percentageShare,
      color: "#FF6B00",
    },
    {
      direction: "right",
      label: "Right Turn",
      count: totals.right.count,
      percentageShare: totals.right.percentageShare,
      color: "#7C3AED",
    },
  ];
}

export function mapTurningAnalyticsToRows(
  data: TurningMovementsAnalyticsDto,
  junctionsMap?: Map<string, JunctionDto>
): JunctionTurningRow[] {
  const periodLabel = formatIstRange(
    data.observationPeriod.start,
    data.observationPeriod.end
  );
  return data.byJunction.map((j) => {
    const meta = junctionsMap?.get(j.junctionId);
    return {
      junctionId: j.junctionId,
      code: j.junctionCode,
      name: j.junctionName,
      corridor: j.corridor ?? meta?.corridor ?? "Demo Corridor",
      junctionType: meta?.junctionType ?? "signalized_4way",
      laneCount: meta?.laneCount ?? 4,
      totalClassified: j.totalMovements,
      left: j.left.count,
      straight: j.straight.count,
      right: j.right.count,
      leftShare: j.left.percentageShare,
      straightShare: j.straight.percentageShare,
      rightShare: j.right.percentageShare,
      observationPeriodLabel: periodLabel,
    };
  });
}
