"use client";

import { Activity, Award, Car, Flame, Info } from "lucide-react";
import { useMemo, useState } from "react";
import { CongestionHeatmap } from "@/components/analytics/CongestionHeatmap";
import { HistoricalFiltersBar } from "@/components/analytics/HistoricalFiltersBar";
import { HistoricalObservationTable } from "@/components/analytics/HistoricalObservationTable";
import { HistoricalTrendChart } from "@/components/analytics/HistoricalTrendChart";
import { JunctionTrendComparisonChart } from "@/components/analytics/JunctionTrendComparisonChart";
import { PeakHourAnalysisChart } from "@/components/analytics/PeakHourAnalysisChart";
import { PeriodComparisonAndInsights } from "@/components/analytics/PeriodComparisonAndInsights";
import { VehicleCategoryTrendsChart } from "@/components/analytics/VehicleCategoryTrendsChart";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import {
  CorridorLeafletMap,
  type MapJunctionNode,
} from "@/components/maps/CorridorLeafletMap";
import {
  RevealSection,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import {
  fetchAnalyticsOverview,
  fetchJunctions,
  fetchTrafficTrends,
  fetchVehicleCategories,
  isApiClientError,
} from "@/lib/api-client";
import {
  classifyCongestionLevel,
  mapJunctionDtoToMetadata,
} from "@/lib/api-mappers";
import {
  addIstDays,
  buildDynamicHistoricalPresets,
  buildTrendQueryChunks,
  computeLiveCongestionHeatmap,
  computeLiveHistoricalInsights,
  computeLiveJunctionComparison,
  computeLiveObservationTable,
  computeLivePeakHours,
  computeLivePeriodComparison,
  mapCategoryDtosToOptions,
  parseIstDayStartMs,
  rebucketTrendPointsIst,
  toIstCalendarDate,
  validateLiveHistoricalFilters,
} from "@/lib/historical-api-transforms";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  ApiTrafficTrendBucket,
  JunctionDto,
  OverviewAnalyticsDto,
  VehicleCategoryDto,
} from "@/types/api";
import type {
  HistoricalAggregationInterval,
  HistoricalDatePresetId,
  HistoricalFilterState,
  VehicleCategoryCode,
} from "@/types/traffic";

interface BootstrapState {
  junctions: JunctionDto[];
  categories: VehicleCategoryDto[];
  overview: OverviewAnalyticsDto;
}

interface LoadedHistoricalSlice {
  aggregateBuckets: ApiTrafficTrendBucket[];
  perJunctionBuckets: Array<[string, ApiTrafficTrendBucket[]]>;
  previousBuckets: ApiTrafficTrendBucket[];
  hasPrecedingWindowInDataset: boolean;
  partialBucketsExcluded: number;
  usedFallbackInterval: boolean;
  fetchIntervalMinutes: HistoricalAggregationInterval;
}

async function fetchChunkedTrends(options: {
  startDateIst: string;
  endDateIst: string;
  requestedInterval: HistoricalAggregationInterval;
  junctionId?: string;
  signal: AbortSignal;
}): Promise<{
  buckets: ApiTrafficTrendBucket[];
  partialBucketsExcluded: number;
  usedFallbackInterval: boolean;
  fetchIntervalMinutes: HistoricalAggregationInterval;
}> {
  const { startDateIst, endDateIst, requestedInterval, junctionId, signal } =
    options;

  // Query 15m or 30m so IST (+05:30) hours and calendar days align cleanly without :30 boundary loss.
  const primaryInterval: 15 | 30 | 60 | 1440 =
    requestedInterval === 15 ? 15 : 30;

  const runChunks = async (interval: 15 | 30 | 60 | 1440) => {
    const chunks = buildTrendQueryChunks(startDateIst, endDateIst, interval);
    if (chunks.length === 0) {
      return { buckets: [], partialBucketsExcluded: 0 };
    }
    const responses = await Promise.all(
      chunks.map((c) =>
        fetchTrafficTrends(
          {
            start: c.start,
            end: c.end,
            junctionId,
            intervalMinutes: interval,
            limit: 1000,
          },
          signal
        )
      )
    );
    const buckets: ApiTrafficTrendBucket[] = [];
    let partialBucketsExcluded = 0;
    for (const r of responses) {
      buckets.push(...r.data.buckets);
      partialBucketsExcluded += r.data.partialBucketsExcluded;
    }
    return { buckets, partialBucketsExcluded };
  };

  try {
    const res = await runChunks(primaryInterval);
    return {
      ...res,
      usedFallbackInterval: false,
      fetchIntervalMinutes: primaryInterval,
    };
  } catch (err) {
    if (
      isApiClientError(err) &&
      err.code === "UNSUPPORTED_AGGREGATION_INTERVAL" &&
      primaryInterval !== requestedInterval
    ) {
      const fallbackRes = await runChunks(requestedInterval);
      return {
        ...fallbackRes,
        usedFallbackInterval: true,
        fetchIntervalMinutes: requestedInterval,
      };
    }
    throw err;
  }
}

export function TrafficAnalyticsView() {
  const {
    data: bootstrap,
    error: bootstrapError,
    isLoading: isBootstrapLoading,
    reload: reloadBootstrap,
  } = useApiResource<BootstrapState>("historical-bootstrap", async (signal) => {
    const [junctionsRes, categoriesRes, overviewRes] = await Promise.all([
      fetchJunctions(signal),
      fetchVehicleCategories(signal),
      fetchAnalyticsOverview(undefined, signal),
    ]);
    return {
      junctions: junctionsRes.data,
      categories: categoriesRes.data,
      overview: overviewRes.data,
    };
  });

  const archiveWindow = useMemo(
    () =>
      buildDynamicHistoricalPresets(
        bootstrap?.overview.datasetRange.start ?? null,
        bootstrap?.overview.datasetRange.end ?? null
      ),
    [
      bootstrap?.overview.datasetRange.start,
      bootstrap?.overview.datasetRange.end,
    ]
  );

  const defaultFilters: HistoricalFilterState = useMemo(() => {
    const preferredPreset =
      archiveWindow.presets.find((p) => p.id === "last_7_days") ??
      archiveWindow.presets[0];
    return {
      presetId: preferredPreset?.id ?? "custom",
      startDateIst: preferredPreset?.startDateIst ?? "",
      endDateIst: preferredPreset?.endDateIst ?? "",
      junctionId: "all",
      categoryCode: "all",
      intervalMinutes: 60,
      comparisonJunctionIds: (bootstrap?.junctions ?? [])
        .slice(0, 3)
        .map((j) => j.id),
      tableSortBy: "timestamp",
      tableSortOrder: "desc",
      tablePage: 1,
    };
  }, [archiveWindow.presets, bootstrap?.junctions]);

  const [filterOverrides, setFilterOverrides] = useState<
    Partial<HistoricalFilterState>
  >({});
  const [activeTab, setActiveTab] = useState<
    "peaks-insights" | "category-junctions" | "heatmap" | "table"
  >("peaks-insights");

  const filters: HistoricalFilterState = useMemo(
    () => ({
      ...defaultFilters,
      ...filterOverrides,
    }),
    [defaultFilters, filterOverrides]
  );

  const updateFilters = (
    updater: (prev: HistoricalFilterState) => Partial<HistoricalFilterState>
  ) => {
    setFilterOverrides((prevOverrides) => ({
      ...prevOverrides,
      ...updater({ ...defaultFilters, ...prevOverrides }),
    }));
  };

  const handleResetFilters = () => setFilterOverrides({});

  const validation = useMemo(
    () => validateLiveHistoricalFilters(filters, bootstrap?.junctions ?? []),
    [filters, bootstrap?.junctions]
  );

  const sliceKey =
    bootstrap && validation.valid && filters.startDateIst && filters.endDateIst
      ? `${filters.startDateIst}|${filters.endDateIst}|${filters.junctionId}|${filters.intervalMinutes}`
      : "idle";

  const {
    data: sliceData,
    error: sliceError,
    isLoading: isSliceLoading,
    isRefreshing: isSliceRefreshing,
    reload: reloadSlice,
  } = useApiResource<LoadedHistoricalSlice | null>(sliceKey, async (signal) => {
    if (sliceKey === "idle" || !bootstrap) return null;

    const junctions = bootstrap.junctions;
    const scopedJunctions =
      filters.junctionId !== "all"
        ? junctions.filter((j) => j.id === filters.junctionId)
        : junctions;
    const scopedJunctionId =
      filters.junctionId !== "all" ? filters.junctionId : undefined;

    const [aggregateRes, ...perJunctionResults] = await Promise.all([
      fetchChunkedTrends({
        startDateIst: filters.startDateIst,
        endDateIst: filters.endDateIst,
        requestedInterval: filters.intervalMinutes,
        junctionId: scopedJunctionId,
        signal,
      }),
      ...scopedJunctions.map(async (j) => {
        const res = await fetchChunkedTrends({
          startDateIst: filters.startDateIst,
          endDateIst: filters.endDateIst,
          requestedInterval: filters.intervalMinutes,
          junctionId: j.id,
          signal,
        });
        return [j.id, res.buckets] as [string, ApiTrafficTrendBucket[]];
      }),
    ]);

    const datasetStartMs = bootstrap.overview.datasetRange.start
      ? Date.parse(bootstrap.overview.datasetRange.start)
      : null;
    const prevStartIst = addIstDays(filters.startDateIst, -validation.daySpan);
    const prevEndIst = addIstDays(filters.startDateIst, -1);
    const prevEndExclusiveMs = parseIstDayStartMs(filters.startDateIst);
    const hasPrecedingWindowInDataset =
      datasetStartMs !== null &&
      prevEndExclusiveMs !== null &&
      prevEndExclusiveMs > datasetStartMs;

    let previousBuckets: ApiTrafficTrendBucket[] = [];
    if (hasPrecedingWindowInDataset) {
      const prevRes = await fetchChunkedTrends({
        startDateIst: prevStartIst,
        endDateIst: prevEndIst,
        requestedInterval: filters.intervalMinutes,
        junctionId: scopedJunctionId,
        signal,
      });
      previousBuckets = prevRes.buckets;
    }

    return {
      aggregateBuckets: aggregateRes.buckets,
      perJunctionBuckets: perJunctionResults,
      previousBuckets,
      hasPrecedingWindowInDataset,
      partialBucketsExcluded: aggregateRes.partialBucketsExcluded,
      usedFallbackInterval: aggregateRes.usedFallbackInterval,
      fetchIntervalMinutes: aggregateRes.fetchIntervalMinutes,
    };
  });

  const categoryOptions = useMemo(
    () => mapCategoryDtosToOptions(bootstrap?.categories ?? []),
    [bootstrap?.categories]
  );

  const junctionMetadataList = useMemo(
    () => (bootstrap?.junctions ?? []).map(mapJunctionDtoToMetadata),
    [bootstrap?.junctions]
  );

  const computedView = useMemo(() => {
    if (!bootstrap || !sliceData || !validation.valid) return null;

    const junctions = bootstrap.junctions;
    const scopedJunctions =
      filters.junctionId !== "all"
        ? junctions.filter((j) => j.id === filters.junctionId)
        : junctions;
    const perJunctionMap = new Map<string, readonly ApiTrafficTrendBucket[]>(
      sliceData.perJunctionBuckets
    );

    const trendPoints = rebucketTrendPointsIst(
      sliceData.aggregateBuckets,
      filters.intervalMinutes,
      filters.categoryCode
    );

    const totalObservedVehicles = trendPoints.reduce(
      (sum, p) => sum + p.totalVehicles,
      0
    );
    const nonEmptyBuckets = trendPoints.filter((p) => p.observationCount > 0);
    const averageVehiclesPerInterval =
      nonEmptyBuckets.length > 0
        ? Math.round(totalObservedVehicles / nonEmptyBuckets.length)
        : 0;

    const observedDates = new Set<string>();
    for (const pt of nonEmptyBuckets) {
      const d = toIstCalendarDate(pt.bucketStart);
      if (d) observedDates.add(d);
    }
    const observedDaysCount = observedDates.size;

    const busiestPoint =
      nonEmptyBuckets.length > 0
        ? nonEmptyBuckets.reduce((max, pt) =>
            pt.totalVehicles > max.totalVehicles ? pt : max
          )
        : null;

    let highestVolumeJunction: {
      junctionId: string;
      code: string;
      name: string;
      vehicles: number;
    } | null = null;
    for (const j of scopedJunctions) {
      const jPoints = rebucketTrendPointsIst(
        perJunctionMap.get(j.id) ?? [],
        filters.intervalMinutes,
        filters.categoryCode
      );
      const sum = jPoints.reduce((acc, p) => acc + p.totalVehicles, 0);
      if (
        sum > 0 &&
        (!highestVolumeJunction || sum > highestVolumeJunction.vehicles)
      ) {
        highestVolumeJunction = {
          junctionId: j.id,
          code: j.code,
          name: j.name,
          vehicles: sum,
        };
      }
    }

    const peakHours = computeLivePeakHours(
      sliceData.aggregateBuckets,
      filters.categoryCode
    );

    const activeComparisonIds =
      filters.junctionId !== "all"
        ? [filters.junctionId]
        : filters.comparisonJunctionIds.filter((id) =>
            junctions.some((j) => j.id === id)
          );
    const comparisonColumns = computeLiveJunctionComparison(
      perJunctionMap,
      filters.intervalMinutes,
      filters.categoryCode,
      activeComparisonIds
    );

    const heatmap = computeLiveCongestionHeatmap(
      scopedJunctions,
      perJunctionMap,
      filters.categoryCode,
      validation.daySpan
    );

    const previousPoints = rebucketTrendPointsIst(
      sliceData.previousBuckets,
      filters.intervalMinutes,
      filters.categoryCode
    );
    const previousVehicles = previousPoints.reduce(
      (sum, p) => sum + p.totalVehicles,
      0
    );

    const periodComparison = computeLivePeriodComparison({
      startDateIst: filters.startDateIst,
      endDateIst: filters.endDateIst,
      daySpan: validation.daySpan,
      expectedStepMinutes: filters.intervalMinutes,
      currentVehicles: totalObservedVehicles,
      currentBucketsCount: nonEmptyBuckets.length,
      previousVehicles,
      previousBucketsCount: previousPoints.filter((p) => p.observationCount > 0)
        .length,
      hasPrecedingWindowInDataset: sliceData.hasPrecedingWindowInDataset,
    });

    const selectedJunction =
      filters.junctionId !== "all"
        ? junctions.find((j) => j.id === filters.junctionId) ?? null
        : null;
    const selectedScopeLabel = selectedJunction
      ? `${selectedJunction.name} (${selectedJunction.code})`
      : `All Demo Junctions (${junctions.length})`;

    const selectedCategoryObj =
      filters.categoryCode === "all"
        ? null
        : categoryOptions.find((c) => c.code === filters.categoryCode) ?? null;
    const selectedCategoryLabel = selectedCategoryObj
      ? selectedCategoryObj.name
      : "All 7 Vehicle Classes";

    const historicalMapNodes: MapJunctionNode[] = junctions.map((j) => {
      const jPoints = rebucketTrendPointsIst(
        perJunctionMap.get(j.id) ?? [],
        filters.intervalMinutes,
        filters.categoryCode
      ).filter((p) => p.observationCount > 0);
      const totalV = jPoints.reduce((s, p) => s + p.totalVehicles, 0);
      const congValues = jPoints
        .map((p) => p.averageCongestionIndex)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      const avgCong =
        congValues.length > 0
          ? Number(
              (
                congValues.reduce((s, v) => s + v, 0) / congValues.length
              ).toFixed(2)
            )
          : null;
      return {
        id: j.id,
        code: j.code,
        name: j.name,
        corridor: j.corridor ?? "Demo Corridor",
        latitude: j.latitude,
        longitude: j.longitude,
        primaryMetricLabel: "Period Vehicles",
        primaryMetricValue: totalV.toLocaleString("en-US"),
        secondaryMetricLabel: "Avg Congestion",
        secondaryMetricValue: avgCong !== null ? avgCong.toFixed(2) : "N/A",
        congestionLevel: classifyCongestionLevel(avgCong),
        congestionIndex: avgCong,
      };
    });

    const insights = computeLiveHistoricalInsights({
      totalObservedVehicles,
      observedDaysCount,
      peakHours,
      highestVolumeJunction,
      comparison: periodComparison,
      categoryLabel: selectedCategoryLabel,
    });

    const table = computeLiveObservationTable({
      junctions: scopedJunctions,
      perJunctionBuckets: perJunctionMap,
      intervalMinutes: filters.intervalMinutes,
      categoryCode: filters.categoryCode,
      sortBy: filters.tableSortBy,
      sortOrder: filters.tableSortOrder,
      page: filters.tablePage,
    });

    return {
      summary: {
        totalObservedVehicles,
        averageVehiclesPerInterval,
        intervalCount: nonEmptyBuckets.length,
        observedDaysCount,
        busiestPeriodLabel: busiestPoint ? busiestPoint.fullLabelIst : null,
        busiestPeriodVehicles: busiestPoint ? busiestPoint.totalVehicles : 0,
        highestVolumeJunction,
      },
      trendPoints,
      peakHours,
      isSingleDayView: validation.daySpan === 1,
      comparisonSeries: {
        columns: comparisonColumns,
        activeJunctionIds: activeComparisonIds,
      },
      heatmap,
      periodComparison,
      insights,
      table,
      selectedScopeLabel,
      selectedCategoryLabel,
      historicalMapNodes,
    };
  }, [bootstrap, sliceData, validation, filters, categoryOptions]);

  const isDefaultFilters =
    filters.presetId === defaultFilters.presetId &&
    filters.startDateIst === defaultFilters.startDateIst &&
    filters.endDateIst === defaultFilters.endDateIst &&
    filters.junctionId === defaultFilters.junctionId &&
    filters.categoryCode === defaultFilters.categoryCode &&
    filters.intervalMinutes === defaultFilters.intervalMinutes;

  const handleSelectPreset = (
    presetId: Exclude<HistoricalDatePresetId, "custom">
  ) => {
    const preset = archiveWindow.presets.find((p) => p.id === presetId);
    if (!preset) return;
    const daySpan =
      presetId === "latest_day"
        ? 1
        : presetId === "last_7_days"
          ? 7
          : 14;
    updateFilters(() => ({
      presetId,
      startDateIst: preset.startDateIst,
      endDateIst: preset.endDateIst,
      intervalMinutes: daySpan > 7 ? 1440 : 60,
      tablePage: 1,
    }));
  };

  if (isBootstrapLoading && !bootstrap) {
    return (
      <div className="space-y-6">
        <AnalyticsLoadingState heightClass="h-[92px]" />
        <AnalyticsLoadingState heightClass="h-[112px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AnalyticsLoadingState heightClass="h-[130px]" />
          <AnalyticsLoadingState heightClass="h-[130px]" />
          <AnalyticsLoadingState heightClass="h-[130px]" />
          <AnalyticsLoadingState heightClass="h-[130px]" />
        </div>
        <AnalyticsLoadingState heightClass="h-[340px]" />
      </div>
    );
  }

  if (bootstrapError && !bootstrap) {
    return (
      <AnalyticsErrorState
        code={bootstrapError.code}
        message={bootstrapError.message}
        onRetry={reloadBootstrap}
      />
    );
  }

  if (!bootstrap) {
    return (
      <AnalyticsEmptyState
        title="No analytics bootstrap data available"
        description="Unable to retrieve active junctions or dataset bounds from the Express API."
      />
    );
  }

  if (!archiveWindow.availableStartDateIst || !archiveWindow.availableEndDateIst) {
    return (
      <AnalyticsEmptyState
        title="No simulated historical observations stored yet"
        description="The backend database currently has 0 simulated traffic observations. Run Simulation generation or initialize demo data first."
      />
    );
  }

  const intervalUnitLabel =
    filters.intervalMinutes === 1440
      ? "per day"
      : `per ${filters.intervalMinutes}m`;

  const activeError = sliceError ?? bootstrapError;

  return (
    <div className="space-y-6">
      {activeError ? (
        <AnalyticsErrorState
          title="Unable to load historical traffic analytics"
          code={activeError.code}
          message={activeError.message}
          onRetry={sliceError ? reloadSlice : reloadBootstrap}
        />
      ) : null}

      {/* Historical Dataset Provenance Banner */}
      <RevealSection>
        <section
          aria-label="Historical dataset notice"
          className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FED7AA] bg-[#FFF0E5]">
              <Info className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#111827]">
                  Simulated Historical Observation Archive
                </span>
                <Badge tone="brand">
                  {archiveWindow.availableStartDateIst} to{" "}
                  {archiveWindow.availableEndDateIst} IST
                </Badge>
                <Badge tone="neutral">Express + PostgreSQL</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                All metrics are aggregated from synthetic simulated observations
                stored in Supabase PostgreSQL via Express REST endpoints — not
                live CCTV or official authority telemetry.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-[#64748B] tabular-nums sm:shrink-0">
            Selected: {filters.startDateIst} to {filters.endDateIst}
            {isSliceRefreshing ? " · Updating..." : ""}
          </span>
        </section>
      </RevealSection>

      {/* Historical Filter Bar */}
      <HistoricalFiltersBar
        junctions={junctionMetadataList}
        availableStartDateIst={archiveWindow.availableStartDateIst}
        availableEndDateIst={archiveWindow.availableEndDateIst}
        datePresets={archiveWindow.presets}
        categories={categoryOptions}
        filters={filters}
        validation={validation}
        isDefaultFilters={isDefaultFilters}
        onSelectPreset={handleSelectPreset}
        onChangeStartDate={(startDateIst) =>
          updateFilters(() => ({
            presetId: "custom",
            startDateIst,
            tablePage: 1,
          }))
        }
        onChangeEndDate={(endDateIst) =>
          updateFilters(() => ({
            presetId: "custom",
            endDateIst,
            tablePage: 1,
          }))
        }
        onChangeJunction={(junctionId) =>
          updateFilters(() => ({ junctionId, tablePage: 1 }))
        }
        onChangeCategory={(categoryCode: "all" | VehicleCategoryCode) =>
          updateFilters(() => ({ categoryCode, tablePage: 1 }))
        }
        onChangeInterval={(intervalMinutes: HistoricalAggregationInterval) =>
          updateFilters(() => ({ intervalMinutes, tablePage: 1 }))
        }
        onReset={handleResetFilters}
      />

      {!validation.valid ? null : isSliceLoading && !computedView ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <AnalyticsLoadingState heightClass="h-[130px]" />
            <AnalyticsLoadingState heightClass="h-[130px]" />
            <AnalyticsLoadingState heightClass="h-[130px]" />
            <AnalyticsLoadingState heightClass="h-[130px]" />
          </div>
          <AnalyticsLoadingState heightClass="h-[340px]" />
        </div>
      ) : computedView ? (
        <>
          {/* Four Historical Summary KPI Cards */}
          <StaggerGroup className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem className="h-full">
              <KpiCard
                kpiCode="KPI 01"
                label="Total Observed"
                value={computedView.summary.totalObservedVehicles.toLocaleString(
                  "en-US"
                )}
                unit="vehicles"
                context={`${computedView.selectedScopeLabel} · ${computedView.selectedCategoryLabel}`}
                tone="brand"
                icon={
                  <Car className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                }
              />
            </StaggerItem>

            <StaggerItem className="h-full">
              <KpiCard
                kpiCode="KPI 02"
                label="Average per Interval"
                value={computedView.summary.averageVehiclesPerInterval.toLocaleString(
                  "en-US"
                )}
                unit={intervalUnitLabel}
                context={`${computedView.summary.intervalCount} non-empty buckets (${computedView.summary.observedDaysCount} days)`}
                tone="neutral"
                icon={
                  <Activity
                    className="h-3.5 w-3.5 text-[#111827]"
                    aria-hidden="true"
                  />
                }
              />
            </StaggerItem>

            <StaggerItem className="h-full">
              <KpiCard
                kpiCode="KPI 03"
                label="Busiest Period"
                value={computedView.summary.busiestPeriodVehicles.toLocaleString(
                  "en-US"
                )}
                unit="vehicles"
                context={
                  computedView.summary.busiestPeriodLabel ??
                  "No peak period in current selection."
                }
                tone="brand"
                icon={
                  <Flame
                    className="h-3.5 w-3.5 text-[#C2410C]"
                    aria-hidden="true"
                  />
                }
              />
            </StaggerItem>

            <StaggerItem className="h-full">
              <KpiCard
                kpiCode="KPI 04"
                label="Top Volume Node"
                value={
                  computedView.summary.highestVolumeJunction
                    ? computedView.summary.highestVolumeJunction.vehicles.toLocaleString(
                        "en-US"
                      )
                    : "0"
                }
                unit="vehicles"
                context={
                  computedView.summary.highestVolumeJunction
                    ? `${computedView.summary.highestVolumeJunction.name} (${computedView.summary.highestVolumeJunction.code})`
                    : "No junction observations in selection."
                }
                tone="neutral"
                icon={
                  <Award
                    className="h-3.5 w-3.5 text-[#111827]"
                    aria-hidden="true"
                  />
                }
              />
            </StaggerItem>
          </StaggerGroup>

          {/* Primary Historical Trend + Period Geographic Snapshot Map */}
          <section
            aria-label="Primary historical traffic trend and geographic snapshot"
            className="grid grid-cols-1 gap-4 xl:grid-cols-12"
          >
            <div className="xl:col-span-7">
              <HistoricalTrendChart
                points={computedView.trendPoints}
                intervalMinutes={filters.intervalMinutes}
                scopeLabel={computedView.selectedScopeLabel}
                categoryLabel={computedView.selectedCategoryLabel}
                totalObservedVehicles={computedView.summary.totalObservedVehicles}
                onResetFilters={handleResetFilters}
              />
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                    Period Congestion Snapshot
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Aggregated historical period averages by node ({filters.startDateIst} to {filters.endDateIst}).
                  </p>
                </div>
                {filters.junctionId !== "all" ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateFilters(() => ({ junctionId: "all", tablePage: 1 }))
                    }
                    className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#111827] hover:border-[#FF6B00] hover:text-[#C2410C]"
                  >
                    All Nodes
                  </button>
                ) : null}
              </div>

              <CorridorLeafletMap
                nodes={computedView.historicalMapNodes}
                selectedJunctionId={
                  filters.junctionId !== "all" ? filters.junctionId : null
                }
                onSelectJunction={(jId) =>
                  updateFilters(() => ({
                    junctionId: filters.junctionId === jId ? "all" : jId,
                    tablePage: 1,
                  }))
                }
                heightClass="h-[290px]"
                modeLabel="Historical Period Averages · Simulated"
              />
            </div>
          </section>

          {/* Progressive Disclosure Tabs for Secondary Historical Analytics */}
          <ScrollReveal>
            <section
              aria-label="Detailed historical analysis views"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-xs">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Detailed Historical Analysis
                  </h2>
                  <p className="text-[11px] text-[#64748B]">
                    Switch analytical modules without stacking overlapping graphs simultaneously.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Historical analytics sections"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      ["peaks-insights", "Peak Hours & Insights"],
                      ["category-junctions", "Categories & Junctions"],
                      ["heatmap", "Congestion Heatmap"],
                      ["table", "Observations Table"],
                    ] as const
                  ).map(([tabId, label]) => {
                    const selected = activeTab === tabId;
                    return (
                      <button
                        key={tabId}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveTab(tabId)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                          selected
                            ? "bg-[#171717] text-white shadow-xs"
                            : "bg-[#F5F6F8] text-[#475569] hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeTab === "peaks-insights" ? (
                <div className="space-y-4">
                  <PeakHourAnalysisChart
                    hours={computedView.peakHours}
                    isSingleDayView={computedView.isSingleDayView}
                    scopeLabel={computedView.selectedScopeLabel}
                    onResetFilters={handleResetFilters}
                  />
                  <PeriodComparisonAndInsights
                    comparison={computedView.periodComparison}
                    insights={computedView.insights}
                  />
                </div>
              ) : null}

              {activeTab === "category-junctions" ? (
                <div className="space-y-4">
                  <VehicleCategoryTrendsChart
                    points={computedView.trendPoints}
                    selectedCategory={filters.categoryCode}
                    categories={categoryOptions}
                    totalObservedVehicles={
                      computedView.summary.totalObservedVehicles
                    }
                    onResetFilters={handleResetFilters}
                  />
                  <JunctionTrendComparisonChart
                    junctions={junctionMetadataList}
                    columns={computedView.comparisonSeries.columns}
                    activeJunctionIds={
                      computedView.comparisonSeries.activeJunctionIds
                    }
                    isSingleJunctionScope={filters.junctionId !== "all"}
                    onToggleComparisonJunction={(jId) =>
                      updateFilters((prev) => {
                        const exists =
                          prev.comparisonJunctionIds.includes(jId);
                        const nextIds = exists
                          ? prev.comparisonJunctionIds.filter((x) => x !== jId)
                          : [...prev.comparisonJunctionIds, jId];
                        return { comparisonJunctionIds: nextIds };
                      })
                    }
                    onResetFilters={handleResetFilters}
                  />
                </div>
              ) : null}

              {activeTab === "heatmap" ? (
                <CongestionHeatmap
                  columns={computedView.heatmap.columns}
                  rows={computedView.heatmap.rows}
                  hasCongestionData={computedView.heatmap.hasCongestionData}
                  onResetFilters={handleResetFilters}
                />
              ) : null}

              {activeTab === "table" ? (
                <HistoricalObservationTable
                  rows={computedView.table.rows}
                  totalRows={computedView.table.totalRows}
                  currentPage={computedView.table.currentPage}
                  totalPages={computedView.table.totalPages}
                  sortBy={filters.tableSortBy}
                  sortOrder={filters.tableSortOrder}
                  onToggleSort={(col) =>
                    updateFilters((prev) => ({
                      tableSortBy: col,
                      tableSortOrder:
                        prev.tableSortBy === col &&
                        prev.tableSortOrder === "desc"
                          ? "asc"
                          : "desc",
                      tablePage: 1,
                    }))
                  }
                  onChangePage={(tablePage) =>
                    updateFilters(() => ({ tablePage }))
                  }
                  onResetFilters={handleResetFilters}
                />
              ) : null}
            </section>
          </ScrollReveal>
        </>
      ) : null}
    </div>
  );
}
