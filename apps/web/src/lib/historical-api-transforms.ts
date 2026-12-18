import {
  CATEGORY_VISUAL_META,
  classifyCongestionLevel,
} from "@/lib/api-mappers";
import type {
  ApiTrafficTrendBucket,
  JunctionDto,
  VehicleCategoryDto,
} from "@/types/api";
import type {
  CongestionHeatmapCell,
  CongestionHeatmapColumn,
  CongestionHeatmapRow,
  CongestionLevel,
  HistoricalAggregationInterval,
  HistoricalDatePresetId,
  HistoricalFilterState,
  HistoricalInsightItem,
  HistoricalObservationTableRow,
  HistoricalPeriodComparison,
  HistoricalTrendPoint,
  HistoricalValidationResult,
  JunctionComparisonSeriesPoint,
  PeakHourSlot,
  VehicleCategoryCode,
} from "@/types/traffic";

export interface DynamicHistoricalDatePreset {
  id: Exclude<HistoricalDatePresetId, "custom">;
  label: string;
  startDateIst: string;
  endDateIst: string;
  description?: string;
}

export interface HistoricalCategoryOption {
  code: VehicleCategoryCode;
  name: string;
  shortName: string;
  color: string;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TABLE_PAGE_SIZE = 12;

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_SHORT_DAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
});

const IST_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const IST_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export const DEFAULT_HISTORICAL_CATEGORIES: readonly HistoricalCategoryOption[] = (
  Object.keys(CATEGORY_VISUAL_META) as VehicleCategoryCode[]
).map((code) => ({
  code,
  name: CATEGORY_VISUAL_META[code].shortName,
  shortName: CATEGORY_VISUAL_META[code].shortName,
  color: CATEGORY_VISUAL_META[code].color,
}));

export function mapCategoryDtosToOptions(
  dtos: readonly VehicleCategoryDto[]
): HistoricalCategoryOption[] {
  if (dtos.length === 0) {
    return [...DEFAULT_HISTORICAL_CATEGORIES];
  }
  return [...dtos]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((dto) => {
      const visual = CATEGORY_VISUAL_META[dto.code] ?? {
        color: "#64748B",
        shortName: dto.name,
      };
      return {
        code: dto.code,
        name: dto.name,
        shortName: visual.shortName,
        color: visual.color,
      };
    });
}

export function toIstCalendarDate(utcIso: string): string | null {
  const ms = Date.parse(utcIso);
  if (Number.isNaN(ms)) return null;
  return IST_DATE_FORMATTER.format(new Date(ms));
}

export function parseIstDayStartMs(dateIst: string): number | null {
  if (!DATE_RE.test(dateIst)) return null;
  const ms = Date.parse(`${dateIst}T00:00:00.000+05:30`);
  if (Number.isNaN(ms)) return null;
  if (IST_DATE_FORMATTER.format(new Date(ms)) !== dateIst) return null;
  return ms;
}

export function addIstDays(dateIst: string, deltaDays: number): string {
  const startMs = parseIstDayStartMs(dateIst);
  if (startMs === null) return dateIst;
  return IST_DATE_FORMATTER.format(new Date(startMs + deltaDays * DAY_MS));
}

export function getInclusiveIstDaySpan(startIst: string, endIst: string): number {
  const s = parseIstDayStartMs(startIst);
  const e = parseIstDayStartMs(endIst);
  if (s === null || e === null || e < s) return 0;
  return Math.round((e - s) / DAY_MS) + 1;
}

export function buildDynamicHistoricalPresets(
  datasetStartUtc: string | null,
  datasetEndUtc: string | null
): {
  availableStartDateIst: string | null;
  availableEndDateIst: string | null;
  presets: DynamicHistoricalDatePreset[];
} {
  if (!datasetStartUtc || !datasetEndUtc) {
    return {
      availableStartDateIst: null,
      availableEndDateIst: null,
      presets: [],
    };
  }
  const endMs = Date.parse(datasetEndUtc);
  const startMs = Date.parse(datasetStartUtc);
  if (Number.isNaN(endMs) || Number.isNaN(startMs) || endMs <= startMs) {
    return {
      availableStartDateIst: null,
      availableEndDateIst: null,
      presets: [],
    };
  }

  // `dataset_end` is an exclusive interval boundary; subtract 1 ms so 18:30Z maps to the ending IST day.
  const availableStartDateIst = IST_DATE_FORMATTER.format(new Date(startMs));
  const availableEndDateIst = IST_DATE_FORMATTER.format(new Date(endMs - 1));
  const totalSpan = getInclusiveIstDaySpan(
    availableStartDateIst,
    availableEndDateIst
  );
  const boundedSpan = Math.min(31, Math.max(1, totalSpan));
  const maxWindowStart =
    totalSpan > 31
      ? addIstDays(availableEndDateIst, -(31 - 1))
      : availableStartDateIst;

  const last7Start =
    totalSpan >= 7
      ? addIstDays(availableEndDateIst, -6)
      : availableStartDateIst;

  const presets: DynamicHistoricalDatePreset[] = [
    {
      id: "latest_day",
      label: "Latest Day",
      startDateIst: availableEndDateIst,
      endDateIst: availableEndDateIst,
      description: `Single IST day (${availableEndDateIst})`,
    },
  ];

  if (totalSpan >= 2) {
    const sevenOrLessSpan = getInclusiveIstDaySpan(last7Start, availableEndDateIst);
    presets.push({
      id: "last_7_days",
      label: sevenOrLessSpan === 7 ? "Last 7 Days" : `Last ${sevenOrLessSpan} Days`,
      startDateIst: last7Start,
      endDateIst: availableEndDateIst,
      description: `${last7Start} to ${availableEndDateIst} IST`,
    });
  }

  if (totalSpan > 7 || totalSpan === 1) {
    presets.push({
      id: "all_14_days",
      label: totalSpan <= 31 ? `All ${totalSpan} Days` : `Latest ${boundedSpan} Days`,
      startDateIst: maxWindowStart,
      endDateIst: availableEndDateIst,
      description: `${maxWindowStart} to ${availableEndDateIst} IST`,
    });
  }

  return {
    availableStartDateIst,
    availableEndDateIst,
    presets,
  };
}

export function validateLiveHistoricalFilters(
  filters: Pick<
    HistoricalFilterState,
    "startDateIst" | "endDateIst" | "junctionId" | "intervalMinutes"
  >,
  junctions: readonly JunctionDto[]
): HistoricalValidationResult {
  const startMs = parseIstDayStartMs(filters.startDateIst);
  const endMs = parseIstDayStartMs(filters.endDateIst);

  if (startMs === null || endMs === null) {
    return {
      valid: false,
      errorCode: "INVALID_DATE_FORMAT",
      errorMessage: "Select valid start and end dates in YYYY-MM-DD (IST) format.",
      daySpan: 0,
    };
  }

  if (endMs < startMs) {
    return {
      valid: false,
      errorCode: "INVALID_DATE_RANGE",
      errorMessage: "End date must be on or after start date.",
      daySpan: 0,
    };
  }

  const daySpan = Math.round((endMs - startMs) / DAY_MS) + 1;
  if (daySpan > 31) {
    return {
      valid: false,
      errorCode: "DATE_RANGE_TOO_LARGE",
      errorMessage:
        "Requested date range exceeds the 31-day backend query limit.",
      daySpan,
    };
  }

  if (
    filters.junctionId !== "all" &&
    junctions.length > 0 &&
    !junctions.some((j) => j.id === filters.junctionId)
  ) {
    return {
      valid: false,
      errorCode: "INVALID_JUNCTION",
      errorMessage: "Selected junction was not found in active demo junctions.",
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

/**
 * Converts inclusive IST calendar dates into backend-compatible UTC boundaries (`end > start`),
 * chunked safely under the backend `limit <= 1000` bucket cap.
 */
export function buildTrendQueryChunks(
  startDateIst: string,
  endDateIst: string,
  fetchIntervalMinutes: 15 | 30 | 60 | 1440
): Array<{ start: string; end: string }> {
  const startMs = parseIstDayStartMs(startDateIst);
  const endDayStartMs = parseIstDayStartMs(endDateIst);
  if (startMs === null || endDayStartMs === null || endDayStartMs < startMs) {
    return [];
  }
  const endExclusiveMs = endDayStartMs + DAY_MS;

  // Backend caps buckets at 1000 per query: 15m -> max 10 days/chunk, 30m -> max 20 days/chunk.
  const maxDaysPerChunk =
    fetchIntervalMinutes === 15 ? 10 : fetchIntervalMinutes === 30 ? 20 : 31;
  const chunkSpanMs = maxDaysPerChunk * DAY_MS;

  const chunks: Array<{ start: string; end: string }> = [];
  for (let cur = startMs; cur < endExclusiveMs; cur += chunkSpanMs) {
    const chunkEnd = Math.min(endExclusiveMs, cur + chunkSpanMs);
    chunks.push({
      start: new Date(cur).toISOString(),
      end: new Date(chunkEnd).toISOString(),
    });
  }
  return chunks;
}

function emptyCategoryTotals(): Record<VehicleCategoryCode, number> {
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

function getBucketCategoryVehicleCount(
  bucket: ApiTrafficTrendBucket,
  categoryCode: "all" | VehicleCategoryCode
): number {
  if (categoryCode === "all") return bucket.totalVehicles;
  return bucket.vehicleCategoryTotals[categoryCode] ?? 0;
}

function getIstBucketBounds(
  utcStartMs: number,
  intervalMinutes: HistoricalAggregationInterval
): { key: string; startMs: number; endMs: number; labelIst: string; fullLabelIst: string } {
  const shifted = new Date(utcStartMs + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();

  if (intervalMinutes === 1440) {
    const bucketIstStart = Date.UTC(year, month, day, 0, 0, 0) - IST_OFFSET_MS;
    const bucketIstEnd = bucketIstStart + DAY_MS;
    const labelIst = IST_SHORT_DAY_FORMATTER.format(new Date(bucketIstStart));
    return {
      key: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      startMs: bucketIstStart,
      endMs: bucketIstEnd,
      labelIst,
      fullLabelIst: `${labelIst} (Full IST Day)`,
    };
  }

  const alignedMinute = Math.floor(minute / intervalMinutes) * intervalMinutes;
  const bucketIstStart =
    Date.UTC(year, month, day, hour, alignedMinute, 0) - IST_OFFSET_MS;
  const bucketIstEnd = bucketIstStart + intervalMinutes * 60 * 1000;
  const dayPart = IST_SHORT_DAY_FORMATTER.format(new Date(bucketIstStart));
  const timeStart = IST_TIME_FORMATTER.format(new Date(bucketIstStart));
  const timeEnd = IST_TIME_FORMATTER.format(new Date(bucketIstEnd));
  return {
    key: new Date(bucketIstStart).toISOString(),
    startMs: bucketIstStart,
    endMs: bucketIstEnd,
    labelIst: intervalMinutes <= 60 ? `${dayPart}, ${timeStart}` : dayPart,
    fullLabelIst: `${dayPart}, ${timeStart}–${timeEnd} IST`,
  };
}

export function rebucketTrendPointsIst(
  buckets: readonly ApiTrafficTrendBucket[],
  intervalMinutes: HistoricalAggregationInterval,
  categoryCode: "all" | VehicleCategoryCode
): HistoricalTrendPoint[] {
  const grouped = new Map<
    string,
    {
      startMs: number;
      endMs: number;
      labelIst: string;
      fullLabelIst: string;
      totalVehicles: number;
      observationCount: number;
      weightedCongSum: number;
      congObsCount: number;
      vehicleCategoryTotals: Record<VehicleCategoryCode, number>;
    }
  >();

  for (const b of buckets) {
    const ms = Date.parse(b.bucketStart);
    if (Number.isNaN(ms)) continue;
    const meta = getIstBucketBounds(ms, intervalMinutes);
    let entry = grouped.get(meta.key);
    if (!entry) {
      entry = {
        startMs: meta.startMs,
        endMs: meta.endMs,
        labelIst: meta.labelIst,
        fullLabelIst: meta.fullLabelIst,
        totalVehicles: 0,
        observationCount: 0,
        weightedCongSum: 0,
        congObsCount: 0,
        vehicleCategoryTotals: emptyCategoryTotals(),
      };
      grouped.set(meta.key, entry);
    }

    entry.totalVehicles += getBucketCategoryVehicleCount(b, categoryCode);
    entry.observationCount += b.observationCount;
    if (
      b.averageCongestionIndex !== null &&
      b.averageCongestionIndex !== undefined &&
      !Number.isNaN(b.averageCongestionIndex)
    ) {
      const weight = Math.max(1, b.observationCount);
      entry.weightedCongSum += b.averageCongestionIndex * weight;
      entry.congObsCount += weight;
    }

    for (const code of Object.keys(entry.vehicleCategoryTotals) as VehicleCategoryCode[]) {
      if (categoryCode === "all" || categoryCode === code) {
        entry.vehicleCategoryTotals[code] += b.vehicleCategoryTotals[code] ?? 0;
      }
    }
  }

  return Array.from(grouped.values())
    .sort((a, b) => a.startMs - b.startMs)
    .map((g) => ({
      bucketStart: new Date(g.startMs).toISOString(),
      bucketEnd: new Date(g.endMs).toISOString(),
      labelIst: g.labelIst,
      fullLabelIst: g.fullLabelIst,
      totalVehicles: g.totalVehicles,
      observationCount: g.observationCount,
      averageCongestionIndex:
        g.congObsCount > 0
          ? Number((g.weightedCongSum / g.congObsCount).toFixed(2))
          : null,
      vehicleCategoryTotals: g.vehicleCategoryTotals,
    }));
}

export function computeLivePeakHours(
  rawBuckets: readonly ApiTrafficTrendBucket[],
  categoryCode: "all" | VehicleCategoryCode
): PeakHourSlot[] {
  const byHour = new Map<
    number,
    { totalVehicles: number; observedDates: Set<string> }
  >();

  for (const b of rawBuckets) {
    const ms = Date.parse(b.bucketStart);
    if (Number.isNaN(ms)) continue;
    const shifted = new Date(ms + IST_OFFSET_MS);
    const hourIst = shifted.getUTCHours();
    const dateKey = IST_DATE_FORMATTER.format(new Date(ms));
    let slot = byHour.get(hourIst);
    if (!slot) {
      slot = { totalVehicles: 0, observedDates: new Set<string>() };
      byHour.set(hourIst, slot);
    }
    slot.totalVehicles += getBucketCategoryVehicleCount(b, categoryCode);
    slot.observedDates.add(dateKey);
  }

  return Array.from(byHour.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hourIst, data]) => {
      const days = Math.max(1, data.observedDates.size);
      return {
        hourIst,
        hourLabel: `${String(hourIst).padStart(2, "0")}:00`,
        totalVehicles: data.totalVehicles,
        averageVehiclesPerDay: Math.round(data.totalVehicles / days),
        observedDaysCount: days,
      };
    });
}

export function computeLiveJunctionComparison(
  perJunctionBuckets: ReadonlyMap<string, readonly ApiTrafficTrendBucket[]>,
  intervalMinutes: HistoricalAggregationInterval,
  categoryCode: "all" | VehicleCategoryCode,
  activeJunctionIds: readonly string[]
): JunctionComparisonSeriesPoint[] {
  const columnMap = new Map<
    string,
    {
      startMs: number;
      labelIst: string;
      fullLabelIst: string;
      valuesByJunction: Record<string, number | null>;
    }
  >();

  for (const jId of activeJunctionIds) {
    const buckets = perJunctionBuckets.get(jId) ?? [];
    const points = rebucketTrendPointsIst(buckets, intervalMinutes, categoryCode);
    for (const pt of points) {
      let col = columnMap.get(pt.bucketStart);
      if (!col) {
        col = {
          startMs: Date.parse(pt.bucketStart),
          labelIst: pt.labelIst,
          fullLabelIst: pt.fullLabelIst,
          valuesByJunction: {},
        };
        columnMap.set(pt.bucketStart, col);
      }
      col.valuesByJunction[jId] = pt.totalVehicles;
    }
  }

  return Array.from(columnMap.values())
    .sort((a, b) => a.startMs - b.startMs)
    .map((col) => {
      const normalized: Record<string, number | null> = {};
      for (const jId of activeJunctionIds) {
        normalized[jId] = col.valuesByJunction[jId] ?? null;
      }
      return {
        bucketStart: new Date(col.startMs).toISOString(),
        labelIst: col.labelIst,
        fullLabelIst: col.fullLabelIst,
        valuesByJunction: normalized,
      };
    });
}

export function computeLiveCongestionHeatmap(
  junctions: readonly JunctionDto[],
  perJunctionBuckets: ReadonlyMap<string, readonly ApiTrafficTrendBucket[]>,
  categoryCode: "all" | VehicleCategoryCode,
  daySpan: number
): {
  columns: CongestionHeatmapColumn[];
  rows: CongestionHeatmapRow[];
  hasCongestionData: boolean;
} {
  // Use IST hours for <= 2 day span (up to 48 columns) or IST calendar days for 3+ days.
  const bucketInterval: HistoricalAggregationInterval = daySpan <= 2 ? 60 : 1440;
  const colMetaMap = new Map<
    string,
    { startMs: number; label: string; fullLabel: string }
  >();
  const perJunctionCells = new Map<
    string,
    Map<
      string,
      {
        weightedCongSum: number;
        congObsCount: number;
        observedVehicles: number;
        observationCount: number;
      }
    >
  >();

  let hasCongestionData = false;

  for (const j of junctions) {
    const raw = perJunctionBuckets.get(j.id) ?? [];
    const points = rebucketTrendPointsIst(raw, bucketInterval, categoryCode);
    const jCells = new Map<
      string,
      {
        weightedCongSum: number;
        congObsCount: number;
        observedVehicles: number;
        observationCount: number;
      }
    >();

    for (const pt of points) {
      const colKey = pt.bucketStart;
      if (!colMetaMap.has(colKey)) {
        colMetaMap.set(colKey, {
          startMs: Date.parse(pt.bucketStart),
          label:
            bucketInterval === 60
              ? IST_TIME_FORMATTER.format(new Date(pt.bucketStart))
              : pt.labelIst,
          fullLabel: pt.fullLabelIst,
        });
      }
      const weight = Math.max(1, pt.observationCount);
      const cong = pt.averageCongestionIndex;
      if (cong !== null) hasCongestionData = true;
      jCells.set(colKey, {
        weightedCongSum: cong !== null ? cong * weight : 0,
        congObsCount: cong !== null ? weight : 0,
        observedVehicles: pt.totalVehicles,
        observationCount: pt.observationCount,
      });
    }
    perJunctionCells.set(j.id, jCells);
  }

  const columns: CongestionHeatmapColumn[] = Array.from(colMetaMap.entries())
    .sort((a, b) => a[1].startMs - b[1].startMs)
    .map(([key, meta]) => ({
      key,
      label: meta.label,
      fullLabel: meta.fullLabel,
    }));

  const rows: CongestionHeatmapRow[] = junctions.map((j) => {
    const cellMap = perJunctionCells.get(j.id);
    const cells: CongestionHeatmapCell[] = columns.map((col) => {
      const stats = cellMap?.get(col.key);
      if (!stats || stats.observationCount === 0) {
        return {
          columnKey: col.key,
          junctionId: j.id,
          averageCongestionIndex: null,
          congestionLevel: null,
          observedVehicles: 0,
          observationCount: 0,
        };
      }
      const avgCong =
        stats.congObsCount > 0
          ? Number((stats.weightedCongSum / stats.congObsCount).toFixed(2))
          : null;
      const level: CongestionLevel = classifyCongestionLevel(avgCong);
      return {
        columnKey: col.key,
        junctionId: j.id,
        averageCongestionIndex: avgCong,
        congestionLevel: level,
        observedVehicles: stats.observedVehicles,
        observationCount: stats.observationCount,
      };
    });

    return {
      junctionId: j.id,
      code: j.code,
      name: j.name,
      cells,
    };
  });

  return { columns, rows, hasCongestionData };
}

export function computeLiveObservationTable(options: {
  junctions: readonly JunctionDto[];
  perJunctionBuckets: ReadonlyMap<string, readonly ApiTrafficTrendBucket[]>;
  intervalMinutes: HistoricalAggregationInterval;
  categoryCode: "all" | VehicleCategoryCode;
  sortBy: "timestamp" | "vehicles";
  sortOrder: "desc" | "asc";
  page: number;
}): {
  rows: HistoricalObservationTableRow[];
  totalRows: number;
  totalPages: number;
  currentPage: number;
} {
  const {
    junctions,
    perJunctionBuckets,
    intervalMinutes,
    categoryCode,
    sortBy,
    sortOrder,
    page,
  } = options;

  const rows: HistoricalObservationTableRow[] = [];

  for (const j of junctions) {
    const raw = perJunctionBuckets.get(j.id) ?? [];
    const points = rebucketTrendPointsIst(raw, intervalMinutes, categoryCode);

    for (const pt of points) {
      let topCode: VehicleCategoryCode = "car";
      let topCount = -1;
      for (const code of Object.keys(pt.vehicleCategoryTotals) as VehicleCategoryCode[]) {
        const count = pt.vehicleCategoryTotals[code] ?? 0;
        if (count > topCount) {
          topCount = count;
          topCode = code;
        }
      }

      const congLevel = classifyCongestionLevel(pt.averageCongestionIndex);
      rows.push({
        observationId: `${j.id}::${pt.bucketStart}`,
        junctionId: j.id,
        junctionCode: j.code,
        junctionName: j.name,
        intervalStart: pt.bucketStart,
        intervalEnd: pt.bucketEnd,
        timestampLabelIst: `${IST_DATETIME_FORMATTER.format(new Date(pt.bucketStart))} IST`,
        observedVehicles: pt.totalVehicles,
        dominantCategoryLabel:
          CATEGORY_VISUAL_META[topCode]?.shortName ?? topCode,
        dominantCategoryCount: Math.max(0, topCount),
        congestionIndex: pt.averageCongestionIndex,
        congestionLevel: congLevel,
        intervalMinutes,
      });
    }
  }

  rows.sort((a, b) => {
    const cmp =
      sortBy === "vehicles"
        ? a.observedVehicles - b.observedVehicles
        : Date.parse(a.intervalStart) - Date.parse(b.intervalStart);
    return sortOrder === "desc" ? -cmp : cmp;
  });

  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / TABLE_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (currentPage - 1) * TABLE_PAGE_SIZE;

  return {
    rows: rows.slice(startIdx, startIdx + TABLE_PAGE_SIZE),
    totalRows,
    totalPages,
    currentPage,
  };
}

export function computeLivePeriodComparison(options: {
  startDateIst: string;
  endDateIst: string;
  daySpan: number;
  expectedStepMinutes: number;
  currentVehicles: number;
  currentBucketsCount: number;
  previousVehicles: number;
  previousBucketsCount: number;
  hasPrecedingWindowInDataset: boolean;
}): HistoricalPeriodComparison {
  const {
    startDateIst,
    endDateIst,
    daySpan,
    expectedStepMinutes,
    currentVehicles,
    currentBucketsCount,
    previousVehicles,
    previousBucketsCount,
    hasPrecedingWindowInDataset,
  } = options;

  const prevStartIst = addIstDays(startDateIst, -daySpan);
  const prevEndIst = addIstDays(startDateIst, -1);

  const curStartLabel = IST_SHORT_DAY_FORMATTER.format(
    new Date(parseIstDayStartMs(startDateIst) ?? Date.now())
  );
  const curEndLabel = IST_SHORT_DAY_FORMATTER.format(
    new Date(parseIstDayStartMs(endDateIst) ?? Date.now())
  );
  const currentLabel =
    daySpan === 1 ? curStartLabel : `${curStartLabel} – ${curEndLabel}`;

  const prevStartLabel = IST_SHORT_DAY_FORMATTER.format(
    new Date(parseIstDayStartMs(prevStartIst) ?? Date.now())
  );
  const prevEndLabel = IST_SHORT_DAY_FORMATTER.format(
    new Date(parseIstDayStartMs(prevEndIst) ?? Date.now())
  );
  const previousLabel =
    daySpan === 1 ? prevStartLabel : `${prevStartLabel} – ${prevEndLabel}`;

  const expectedBuckets = Math.max(
    1,
    Math.round((daySpan * DAY_MS) / (expectedStepMinutes * 60 * 1000))
  );
  const currentCoveragePct = Math.min(
    100,
    Math.round((currentBucketsCount / expectedBuckets) * 100)
  );
  const previousCoveragePct = hasPrecedingWindowInDataset
    ? Math.min(100, Math.round((previousBucketsCount / expectedBuckets) * 100))
    : 0;

  if (!hasPrecedingWindowInDataset || previousCoveragePct < 50 || currentCoveragePct < 50) {
    return {
      status: "insufficient_data",
      reason: !hasPrecedingWindowInDataset
        ? `Preceding window (${previousLabel}) falls outside the stored dataset range.`
        : `Equivalent comparison requires at least 50% bucket coverage in both periods (current ${currentCoveragePct}%, preceding ${previousCoveragePct}%).`,
      currentLabel,
      previousLabel,
      currentVehicles,
      previousVehicles,
      absoluteDelta: 0,
      percentageDelta: null,
      currentCoveragePct,
      previousCoveragePct,
    };
  }

  const absoluteDelta = currentVehicles - previousVehicles;
  const percentageDelta =
    previousVehicles > 0
      ? Number(((absoluteDelta / previousVehicles) * 100).toFixed(1))
      : null;

  return {
    status: "available",
    reason: null,
    currentLabel,
    previousLabel,
    currentVehicles,
    previousVehicles,
    absoluteDelta,
    percentageDelta,
    currentCoveragePct,
    previousCoveragePct,
  };
}

export function computeLiveHistoricalInsights(options: {
  totalObservedVehicles: number;
  observedDaysCount: number;
  peakHours: readonly PeakHourSlot[];
  highestVolumeJunction: { name: string; code: string; vehicles: number } | null;
  comparison: HistoricalPeriodComparison;
  categoryLabel: string;
}): HistoricalInsightItem[] {
  const {
    totalObservedVehicles,
    observedDaysCount,
    peakHours,
    highestVolumeJunction,
    comparison,
    categoryLabel,
  } = options;

  const items: HistoricalInsightItem[] = [];

  if (peakHours.length > 0) {
    const busiestHour = peakHours.reduce((max, h) =>
      h.averageVehiclesPerDay > max.averageVehiclesPerDay ? h : max
    );
    items.push({
      id: "peak-hour",
      label: "Peak Demand Hour (IST)",
      value: `${busiestHour.hourLabel} IST`,
      detail: `Averaged ${busiestHour.averageVehiclesPerDay.toLocaleString("en-US")} vehicles/day across ${busiestHour.observedDaysCount} observed day(s).`,
    });
  }

  if (highestVolumeJunction) {
    items.push({
      id: "top-junction",
      label: "Highest-Volume Node",
      value: highestVolumeJunction.name,
      detail: `${highestVolumeJunction.vehicles.toLocaleString("en-US")} observed vehicles (${highestVolumeJunction.code}; distinct from congestion severity).`,
    });
  }

  items.push({
    id: "daily-average",
    label: "Daily Average Throughput",
    value:
      observedDaysCount > 0
        ? `${Math.round(totalObservedVehicles / observedDaysCount).toLocaleString("en-US")} / day`
        : "0 / day",
    detail: `Scope: ${categoryLabel} across ${observedDaysCount} observed day(s).`,
  });

  if (comparison.status === "available") {
    const sign = comparison.absoluteDelta >= 0 ? "+" : "";
    items.push({
      id: "period-delta",
      label: `vs. ${comparison.previousLabel}`,
      value: `${sign}${comparison.absoluteDelta.toLocaleString("en-US")} vehicles`,
      detail:
        comparison.percentageDelta !== null
          ? `${sign}${comparison.percentageDelta.toFixed(1)}% over equivalent preceding window.`
          : "Previous period recorded zero vehicles.",
    });
  }

  return items;
}
