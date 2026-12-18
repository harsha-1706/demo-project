"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  Car,
  CheckCircle2,
  GitFork,
  History,
  Info,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ComponentType } from "react";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import {
  ObservationFilters,
  type LiveObservationFilterState,
} from "@/components/dashboard/ObservationFilters";
import { OperationalStatusStrip } from "@/components/dashboard/OperationalStatusStrip";
import { TrafficVolumeChart } from "@/components/dashboard/TrafficVolumeChart";
import { VehicleDistributionChart } from "@/components/dashboard/VehicleDistributionChart";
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
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import {
  fetchAnalyticsOverview,
  fetchCongestionAnalytics,
  fetchForecasts,
  fetchJunctionAnalytics,
  fetchJunctions,
  fetchTrafficTrends,
  fetchVehicleDistribution,
} from "@/lib/api-client";
import {
  buildLiveTimeWindowOptions,
  formatIstRange,
  mapCategoryDistributionDtos,
  mapJunctionCongestionSummaryToOverviewRow,
  mapTrendBucketDto,
} from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  CongestionAnalyticsDto,
  ForecastRecordDto,
  JunctionAnalyticsDto,
  JunctionDto,
  OverviewAnalyticsDto,
  TrafficTrendsDto,
  VehicleDistributionDto,
} from "@/types/api";
import type { JunctionOverviewRow } from "@/types/traffic";

const DEFAULT_FILTERS: LiveObservationFilterState = {
  junctionId: "all",
  windowId: "all",
  intervalMinutes: 30,
  junctionSort: "desc",
};

interface ConnectedModuleCard {
  id: string;
  title: string;
  href: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

const CONNECTED_MODULES: readonly ConnectedModuleCard[] = [
  {
    id: "traffic-analytics",
    title: "Historical Analytics",
    href: "/analytics",
    description:
      "Multi-interval volume trends, congestion indices, average speeds, and 7-class breakdowns.",
    icon: History,
  },
  {
    id: "turning-patterns",
    title: "Turning Patterns",
    href: "/turning-patterns",
    description:
      "Left, straight, and right directional split across monitored corridor junctions.",
    icon: GitFork,
  },
  {
    id: "forecasting",
    title: "Short-Term Forecasting",
    href: "/forecasting",
    description:
      "Statistical baseline predictions across 15–120 min horizons with MAE/RMSE/MAPE evaluation.",
    icon: TrendingUp,
  },
  {
    id: "simulation",
    title: "Simulation Controls",
    href: "/simulation",
    description:
      "Scenario inspection and controlled generation of synthetic traffic observation batches.",
    icon: SlidersHorizontal,
  },
];

interface LoadedOverviewState {
  junctions: JunctionDto[];
  overview: OverviewAnalyticsDto;
  trends: TrafficTrendsDto;
  vehicleDistribution: VehicleDistributionDto;
  congestion: CongestionAnalyticsDto;
  junctionStats: JunctionAnalyticsDto[];
  forecasts: ForecastRecordDto[];
  datasetBounds: { start: string | null; end: string | null };
}

export function OverviewDashboard() {
  const [filters, setFilters] =
    useState<LiveObservationFilterState>(DEFAULT_FILTERS);

  const requestKey = `${filters.junctionId}|${filters.windowId}|${filters.intervalMinutes}`;
  const {
    data: state,
    error,
    isLoading,
    isRefreshing,
    reload,
  } = useApiResource<LoadedOverviewState>(requestKey, async (signal) => {
    const [junctionsRes, fullOverviewRes] = await Promise.all([
      fetchJunctions(signal),
      fetchAnalyticsOverview(undefined, signal),
    ]);

    const junctions = junctionsRes.data;
    const fullBounds = fullOverviewRes.data.datasetRange;
    const activeWindows = buildLiveTimeWindowOptions(
      fullBounds.start,
      fullBounds.end
    );
    const selectedWindow =
      activeWindows.find((w) => w.id === filters.windowId) ?? activeWindows[0];

    const timeParams = {
      ...(selectedWindow.start ? { start: selectedWindow.start } : {}),
      ...(selectedWindow.end ? { end: selectedWindow.end } : {}),
    };
    const scopedJunctionId =
      filters.junctionId !== "all" ? filters.junctionId : undefined;

    const [
      scopedOverviewRes,
      trendsRes,
      vehicleDistRes,
      congestionRes,
      forecastsRes,
      ...perJunctionRes
    ] = await Promise.all([
      filters.windowId === "all"
        ? Promise.resolve(fullOverviewRes)
        : fetchAnalyticsOverview(timeParams, signal),
      fetchTrafficTrends(
        {
          ...timeParams,
          junctionId: scopedJunctionId,
          intervalMinutes: filters.intervalMinutes,
        },
        signal
      ),
      fetchVehicleDistribution(
        {
          ...timeParams,
          junctionId: scopedJunctionId,
        },
        signal
      ),
      fetchCongestionAnalytics(
        {
          ...timeParams,
          junctionId: scopedJunctionId,
          intervalMinutes: filters.intervalMinutes,
        },
        signal
      ),
      fetchForecasts(
        {
          junctionId: scopedJunctionId,
          horizonMinutes: 30,
          limit: 200,
        },
        signal
      ),
      ...junctions.map((j) =>
        fetchJunctionAnalytics(j.id, timeParams, signal)
      ),
    ]);

    return {
      junctions,
      overview: scopedOverviewRes.data,
      trends: trendsRes.data,
      vehicleDistribution: vehicleDistRes.data,
      congestion: congestionRes.data,
      junctionStats: perJunctionRes.map((r) => r.data),
      forecasts: forecastsRes.data,
      datasetBounds: fullBounds,
    };
  });

  const windowOptions = useMemo(
    () =>
      buildLiveTimeWindowOptions(
        state?.datasetBounds.start ?? null,
        state?.datasetBounds.end ?? null
      ),
    [state?.datasetBounds.start, state?.datasetBounds.end]
  );

  const isDefaultFilters =
    filters.junctionId === DEFAULT_FILTERS.junctionId &&
    filters.windowId === DEFAULT_FILTERS.windowId &&
    filters.intervalMinutes === DEFAULT_FILTERS.intervalMinutes &&
    filters.junctionSort === DEFAULT_FILTERS.junctionSort;

  const handleResetFilters = () => setFilters(DEFAULT_FILTERS);

  if (isLoading && !state) {
    return (
      <div className="space-y-6">
        <OperationalStatusStrip
          monitoredJunctionsCount={null}
          highCongestionCount={null}
          observationWindowIst="Loading IST window..."
          forecastStatusLabel="Syncing forecasts..."
          isRefreshing
        />
        <header className="space-y-2">
          <span className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            01 · Control Tower · Bengaluru North
          </span>
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-[#111827] sm:text-3xl">
            Monitoring urban mobility.
            <span className="block text-[#64748B]">
              Loading live corridor telemetry...
            </span>
          </h1>
        </header>
        <AnalyticsLoadingState heightClass="h-[110px]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AnalyticsLoadingState heightClass="h-[150px]" />
          <AnalyticsLoadingState heightClass="h-[150px]" />
          <AnalyticsLoadingState heightClass="h-[150px]" />
          <AnalyticsLoadingState heightClass="h-[150px]" />
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <AnalyticsLoadingState heightClass="h-[340px]" />
          </div>
          <div className="xl:col-span-4">
            <AnalyticsLoadingState heightClass="h-[340px]" />
          </div>
        </div>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="space-y-6">
        <OperationalStatusStrip
          monitoredJunctionsCount={null}
          highCongestionCount={null}
          observationWindowIst="Backend unavailable"
          forecastStatusLabel="Unavailable"
          isUnavailable
        />
        <header className="space-y-2">
          <span className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            01 · Control Tower · Bengaluru North
          </span>
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-[#111827] sm:text-3xl">
            Monitoring urban mobility.
            <span className="block text-[#B91C1C]">
              Backend telemetry connection unavailable.
            </span>
          </h1>
        </header>
        <AnalyticsErrorState
          code={error.code}
          message={error.message}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!state) {
    return (
      <div className="space-y-6">
        <OperationalStatusStrip
          monitoredJunctionsCount={0}
          highCongestionCount={0}
          observationWindowIst="No observations"
          forecastStatusLabel="No forecasts"
        />
        <header className="space-y-2">
          <span className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            01 · Control Tower · Bengaluru North
          </span>
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-[#111827] sm:text-3xl">
            Monitoring urban mobility.
            <span className="block text-[#64748B]">
              Awaiting observation records.
            </span>
          </h1>
        </header>
        <AnalyticsEmptyState
          title="No overview data returned"
          description="The backend returned no traffic analytics payload."
        />
      </div>
    );
  }

  const {
    junctions,
    overview,
    trends,
    vehicleDistribution,
    congestion,
    junctionStats,
    forecasts,
  } = state;

  const selectedJunction =
    filters.junctionId !== "all"
      ? junctions.find((j) => j.id === filters.junctionId) ?? null
      : null;

  const selectedJunctionLabel = selectedJunction
    ? `${selectedJunction.name} (${selectedJunction.code})`
    : `All Demo Junctions (${junctions.length})`;

  const periodStart =
    vehicleDistribution.observationPeriod.start ?? overview.datasetRange.start;
  const periodEnd =
    vehicleDistribution.observationPeriod.end ?? overview.datasetRange.end;
  const observationPeriodRangeIst = formatIstRange(periodStart, periodEnd);

  const totalObservedVehicles = vehicleDistribution.totalVehicles;
  const totalPcu = vehicleDistribution.totalPcu;

  const congestionByJunctionId = new Map(
    congestion.junctionSummaries.map((c) => [c.junctionId, c])
  );
  const statsByJunctionId = new Map(
    junctionStats.map((s) => [s.junction.id, s])
  );

  const junctionRowsRaw: JunctionOverviewRow[] = junctions.map((j) => {
    const stat = statsByJunctionId.get(j.id);
    const cong = congestionByJunctionId.get(j.id);
    return mapJunctionCongestionSummaryToOverviewRow({
      junction: j,
      congestion: cong,
      observedVehicles: stat?.totalVehicles ?? 0,
      totalScopeVehicles: overview.totalVehicles || totalObservedVehicles,
      averageSpeedKmh: stat?.averageSpeedKmh ?? null,
      observationPeriodLabel: observationPeriodRangeIst,
    });
  });

  const scopedJunctionRows = (
    selectedJunction
      ? junctionRowsRaw.filter((r) => r.junctionId === selectedJunction.id)
      : junctionRowsRaw
  ).sort((a, b) =>
    filters.junctionSort === "desc"
      ? b.observedVehicles - a.observedVehicles
      : a.observedVehicles - b.observedVehicles
  );

  const highCongestionJunctionsCount = scopedJunctionRows.filter(
    (r) => r.congestionLevel === "high" || r.congestionLevel === "severe"
  ).length;
  const moderateCongestionJunctionsCount = scopedJunctionRows.filter(
    (r) => r.congestionLevel === "moderate"
  ).length;
  const lowCongestionJunctionsCount = scopedJunctionRows.filter(
    (r) => r.congestionLevel === "low"
  ).length;

  const trendBuckets = trends.buckets.map(mapTrendBucketDto);
  const totalReconciledTrendVehicles = trendBuckets.reduce(
    (sum, b) => sum + b.totalVehicles,
    0
  );
  const categoryItems = mapCategoryDistributionDtos(vehicleDistribution.categories);
  const totalReconciledCategoryVehicles = categoryItems.reduce(
    (sum, c) => sum + c.totalVehicles,
    0
  );

  let latestForecastTotal: number | null = null;
  let latestForecastWindowIst = "No 30-min forecast generated";
  if (forecasts.length > 0) {
    const latestGeneratedAt = forecasts.reduce(
      (max, f) =>
        Date.parse(f.forecastGeneratedAt) > Date.parse(max)
          ? f.forecastGeneratedAt
          : max,
      forecasts[0].forecastGeneratedAt
    );
    const latestBatch = forecasts.filter(
      (f) => f.forecastGeneratedAt === latestGeneratedAt
    );
    const minTargetStart = latestBatch.reduce(
      (min, f) =>
        Date.parse(f.targetIntervalStart) < Date.parse(min)
          ? f.targetIntervalStart
          : min,
      latestBatch[0].targetIntervalStart
    );
    const maxTargetEnd = latestBatch.reduce(
      (max, f) =>
        Date.parse(f.targetIntervalEnd) > Date.parse(max)
          ? f.targetIntervalEnd
          : max,
      latestBatch[0].targetIntervalEnd
    );
    latestForecastTotal = latestBatch.reduce(
      (sum, f) => sum + f.predictedVehicleCount,
      0
    );
    latestForecastWindowIst = formatIstRange(minTargetStart, maxTargetEnd);
  }

  const isReconciled =
    totalObservedVehicles === totalReconciledCategoryVehicles &&
    (trends.partialBucketsExcluded > 0 ||
      totalObservedVehicles === totalReconciledTrendVehicles);

  const activeJunctionCount = selectedJunction
    ? 1
    : overview.observedJunctionCount || junctions.length;
  const volumeSparkline = trendBuckets.map((bucket) => bucket.totalVehicles);

  const attentionLine =
    highCongestionJunctionsCount > 0
      ? `${highCongestionJunctionsCount} ${
          highCongestionJunctionsCount === 1
            ? "junction requires"
            : "junctions require"
        } attention.`
      : scopedJunctionRows.length > 0
        ? "All monitored junctions within normal limits."
        : "Awaiting corridor observation records.";

  const forecastStatusLabel =
    latestForecastTotal !== null
      ? `+30m · ${latestForecastTotal.toLocaleString("en-US")} vehicles`
      : "Pending batch";

  const junctionLookup = new Map(junctions.map((j) => [j.id, j]));
  const mapNodes: MapJunctionNode[] = scopedJunctionRows.map((row) => {
    const jDto = junctionLookup.get(row.junctionId);
    return {
      id: row.junctionId,
      code: row.code,
      name: row.name,
      corridor: row.corridor,
      latitude: jDto?.latitude ?? null,
      longitude: jDto?.longitude ?? null,
      primaryMetricLabel: "Vehicles",
      primaryMetricValue: row.observedVehicles.toLocaleString("en-US"),
      secondaryMetricLabel: "Congestion Index",
      secondaryMetricValue:
        row.averageCongestionIndex !== null
          ? row.averageCongestionIndex.toFixed(2)
          : "N/A",
      congestionLevel: row.congestionLevel,
      congestionIndex: row.averageCongestionIndex,
    };
  });

  const watchlistRows = [...scopedJunctionRows].sort((a, b) => {
    const aIdx = a.averageCongestionIndex ?? -1;
    const bIdx = b.averageCongestionIndex ?? -1;
    if (bIdx !== aIdx) return bIdx - aIdx;
    return b.observedVehicles - a.observedVehicles;
  });

  const activeMapJunctionId =
    filters.junctionId !== "all" ? filters.junctionId : null;

  return (
    <div className="space-y-5">
      {/* Region B — Compact Dark Operational Status Strip */}
      <OperationalStatusStrip
        monitoredJunctionsCount={activeJunctionCount}
        highCongestionCount={highCongestionJunctionsCount}
        observationWindowIst={observationPeriodRangeIst}
        forecastStatusLabel={forecastStatusLabel}
        isRefreshing={isRefreshing}
      />

      {error ? (
        <AnalyticsErrorState
          title="Background refresh failed"
          code={error.code}
          message={error.message}
          onRetry={reload}
        />
      ) : null}

      {/* Region C — Unboxed Navlo-Inspired Editorial Decision Lead */}
      <RevealSection>
        <section
          aria-labelledby="control-tower-heading"
          className="px-0.5 pt-0.5"
        >
          <div className="flex flex-col gap-3.5 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded border border-[#E5E7EB] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
                  01 · Control Tower · Bengaluru North
                </span>
                <span className="font-mono text-[11px] font-medium text-[#64748B]">
                  {overview.totalObservations.toLocaleString("en-US")} simulated records
                </span>
                {isRefreshing ? (
                  <Badge tone="neutral">
                    <RefreshCw
                      className="h-3 w-3 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Syncing</span>
                  </Badge>
                ) : null}
              </div>

              <h1
                id="control-tower-heading"
                className="text-2xl font-extrabold tracking-[-0.03em] text-[#111827] sm:text-[32px] sm:leading-[1.08]"
              >
                Monitoring urban mobility.{" "}
                <span
                  className={
                    highCongestionJunctionsCount > 0
                      ? "text-[#C2410C]"
                      : scopedJunctionRows.length > 0
                        ? "text-[#15803D]"
                        : "text-[#64748B]"
                  }
                >
                  {attentionLine}
                </span>
              </h1>

              <p className="flex items-center gap-1.5 text-xs text-[#64748B]">
                <Info
                  className="h-3.5 w-3.5 shrink-0 text-[#C2410C]"
                  aria-hidden="true"
                />
                <span>
                  Scope: <strong className="font-semibold text-[#111827]">{selectedJunctionLabel}</strong>{" "}
                  &middot; {observationPeriodRangeIst} &middot; Synthetic Express/PostgreSQL corridor data (not live CCTV).
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
              <Link
                href="/junctions"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#171717] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                <span>Junction Explorer</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/simulation"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-3 py-1.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#EA580C] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
              >
                <span>Simulation Studio</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </RevealSection>

      {/* Compact Observation Filters */}
      <ObservationFilters
        junctions={junctions}
        windowOptions={windowOptions}
        filters={filters}
        isDefaultFilters={isDefaultFilters}
        onChangeJunction={(junctionId) =>
          setFilters((prev) => ({ ...prev, junctionId }))
        }
        onChangeWindow={(windowId) =>
          setFilters((prev) => ({ ...prev, windowId }))
        }
        onChangeInterval={(intervalMinutes) =>
          setFilters((prev) => ({ ...prev, intervalMinutes }))
        }
        onReset={handleResetFilters}
      />

      {/* Region D — Compact Navlo-Proportioned KPI Cards */}
      <section aria-labelledby="kpi-section-heading">
        <h2 id="kpi-section-heading" className="sr-only">
          Key Mobility Indicators
        </h2>
        <StaggerGroup className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem className="h-full">
            <KpiCard
              kpiCode="KPI 01"
              label="Total Observed"
              value={totalObservedVehicles.toLocaleString("en-US")}
              unit="vehicles"
              context={`PCU ${totalPcu.toLocaleString("en-US", {
                maximumFractionDigits: 1,
              })} · ${selectedJunctionLabel}`}
              tone="brand"
              sparkline={
                volumeSparkline.length >= 2 ? volumeSparkline : undefined
              }
              icon={
                <Car className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
              }
            />
          </StaggerItem>

          <StaggerItem className="h-full">
            <KpiCard
              kpiCode="KPI 02"
              label="Monitored Junctions"
              value={String(activeJunctionCount)}
              unit={activeJunctionCount === 1 ? "node" : "nodes"}
              context={`${overview.totalJunctions} corridor nodes registered in network`}
              tone="neutral"
              icon={
                <MapPin className="h-3.5 w-3.5 text-[#111827]" aria-hidden="true" />
              }
              footer={
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Avg Congestion Index</span>
                  <span className="font-mono font-semibold text-[#111827] tabular-nums">
                    {overview.averageCongestionIndex !== null
                      ? overview.averageCongestionIndex.toFixed(2)
                      : "Unavailable"}
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem className="h-full">
            <KpiCard
              kpiCode="KPI 03"
              label="High Congestion"
              value={String(highCongestionJunctionsCount)}
              unit={highCongestionJunctionsCount === 1 ? "junction" : "junctions"}
              isAlert={highCongestionJunctionsCount > 0}
              context={
                overview.mostCongestedJunction
                  ? `Peak: ${overview.mostCongestedJunction.junctionName} (${overview.mostCongestedJunction.averageCongestionIndex.toFixed(
                      2
                    )})`
                  : "No congestion observations recorded."
              }
              tone="high"
              icon={
                <AlertTriangle
                  className="h-3.5 w-3.5 text-[#DC2626]"
                  aria-hidden="true"
                />
              }
              footer={
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="text-[#B91C1C]">
                    {highCongestionJunctionsCount} High
                  </span>
                  <span className="text-[#94A3B8]">&middot;</span>
                  <span className="text-[#B45309]">
                    {moderateCongestionJunctionsCount} Mod
                  </span>
                  <span className="text-[#94A3B8]">&middot;</span>
                  <span className="text-[#15803D]">
                    {lowCongestionJunctionsCount} Low
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem className="h-full">
            <KpiCard
              kpiCode="KPI 04"
              label="Next 30-Min Forecast"
              value={
                latestForecastTotal !== null
                  ? latestForecastTotal.toLocaleString("en-US")
                  : "Pending"
              }
              unit={latestForecastTotal !== null ? "vehicles" : ""}
              context="Statistical baseline projection (simulated basis)"
              tone="forecast"
              icon={
                <TrendingUp
                  className="h-3.5 w-3.5 text-[#7C3AED]"
                  aria-hidden="true"
                />
              }
              footer={
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="truncate pr-2 font-medium text-[#6D28D9]">
                    {latestForecastWindowIst}
                  </span>
                  <Link
                    href="/forecasting"
                    className="shrink-0 font-semibold text-[#6D28D9] underline-offset-2 hover:underline"
                  >
                    Inspect
                  </Link>
                </div>
              }
            />
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* Region E — Primary Mobility Intelligence Workspace (60:40 Corridor Map + Congestion Watchlist) */}
      <section
        aria-label="Primary Bengaluru corridor map and congestion watchlist"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight text-[#111827]">
                  Bengaluru Corridor Map
                </h2>
                <Badge tone="brand">Geographic Overview</Badge>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Select any junction marker to focus metrics or inspect its congestion profile.
              </p>
            </div>
            {activeMapJunctionId ? (
              <button
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, junctionId: "all" }))
                }
                className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#111827] hover:border-[#FF6B00] hover:text-[#C2410C]"
              >
                Show All Nodes
              </button>
            ) : null}
          </div>

          <CorridorLeafletMap
            nodes={mapNodes}
            selectedJunctionId={activeMapJunctionId}
            onSelectJunction={(jId) =>
              setFilters((prev) => ({
                ...prev,
                junctionId: prev.junctionId === jId ? "all" : jId,
              }))
            }
            heightClass="h-[360px]"
          />
        </div>

        <aside
          aria-labelledby="watchlist-heading"
          className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 xl:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2
                  id="watchlist-heading"
                  className="text-base font-bold tracking-tight text-[#111827]"
                >
                  Congestion Watchlist
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Prioritized by observed congestion index ({observationPeriodRangeIst})
                </p>
              </div>
              <Link
                href="/junctions"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline"
              >
                <span>Open Explorer</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {watchlistRows.length === 0 ? (
              <div className="mt-4">
                <AnalyticsEmptyState
                  title="No junctions in current scope"
                  description="Reset filters to view active Bengaluru corridor junctions."
                  onResetFilters={handleResetFilters}
                />
              </div>
            ) : (
              <ul className="mt-3.5 space-y-2">
                {watchlistRows.map((row) => {
                  const isFocused = filters.junctionId === row.junctionId;
                  return (
                    <li key={row.junctionId}>
                      <div
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                          isFocused
                            ? "border-[#FF6B00] bg-[#FFF0E5]/55"
                            : "border-[#E5E7EB] bg-[#F8FAFC] hover:border-[#CBD5E1] hover:bg-white"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setFilters((prev) => ({
                              ...prev,
                              junctionId:
                                prev.junctionId === row.junctionId
                                  ? "all"
                                  : row.junctionId,
                            }))
                          }
                          aria-pressed={isFocused}
                          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <CongestionBadge level={row.congestionLevel} />
                            <span className="font-mono text-[11px] font-semibold text-[#475569]">
                              {row.code}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-xs font-bold text-[#111827]">
                            {row.name}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                            {row.corridor}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-3 text-right">
                          <div>
                            <div className="font-mono text-xs font-bold text-[#111827] tabular-nums">
                              {row.observedVehicles.toLocaleString("en-US")}
                            </div>
                            <div className="font-mono text-[10px] text-[#64748B] tabular-nums">
                              Idx{" "}
                              {row.averageCongestionIndex !== null
                                ? row.averageCongestionIndex.toFixed(2)
                                : "--"}
                            </div>
                          </div>
                          <Link
                            href="/junctions"
                            aria-label={`Inspect ${row.name} in Junction Explorer`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#475569] transition-colors hover:border-[#FF6B00] hover:text-[#C2410C]"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] text-[#64748B]">
            Click any junction to highlight its marker and filter volume trends.
          </div>
        </aside>
      </section>

      {/* Region F — Supporting Analytics (Viewport Scroll Reveal) */}
      <ScrollReveal>
        <section
          aria-label="Corridor traffic volume and fleet breakdown"
          className="grid grid-cols-1 gap-4 xl:grid-cols-12"
        >
          <div className="xl:col-span-7">
            <TrafficVolumeChart
              buckets={trendBuckets}
              intervalMinutes={filters.intervalMinutes}
              selectedScopeLabel={selectedJunctionLabel}
              totalReconciledVehicles={totalReconciledTrendVehicles}
              onResetFilters={handleResetFilters}
            />
          </div>
          <div className="xl:col-span-5">
            <VehicleDistributionChart
              categories={categoryItems}
              totalVehicles={totalReconciledCategoryVehicles}
              observationPeriodLabel={observationPeriodRangeIst}
              onResetFilters={handleResetFilters}
            />
          </div>
        </section>
      </ScrollReveal>

      {/* Region G — Observation Reconciliation & Analytical Deep Links */}
      <ScrollReveal delay={0.07}>
        <section
          aria-labelledby="observation-summary-heading"
          className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="observation-summary-heading"
                  className="text-base font-bold tracking-tight text-[#111827]"
                >
                  Observation Reconciliation &amp; Analytical Modules
                </h2>
                <Badge tone={isReconciled ? "low" : "moderate"}>
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {isReconciled
                      ? "Cross-Endpoint Reconciled"
                      : `${trends.partialBucketsExcluded} partial excluded`}
                  </span>
                </Badge>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                Scope: {selectedJunctionLabel} &middot; {observationPeriodRangeIst} &middot; Trend Sum:{" "}
                <span className="font-mono font-semibold text-[#111827] tabular-nums">
                  {totalReconciledTrendVehicles.toLocaleString("en-US")}
                </span>{" "}
                &middot; 7-Class Sum:{" "}
                <span className="font-mono font-semibold text-[#111827] tabular-nums">
                  {totalReconciledCategoryVehicles.toLocaleString("en-US")}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {CONNECTED_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link
                  key={mod.id}
                  href={mod.href}
                  className="group flex items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 transition-colors hover:border-[#FF6B00]/60 hover:bg-[#FFF0E5]/50"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className="h-4 w-4 shrink-0 text-[#C2410C]"
                      aria-hidden="true"
                    />
                    <span className="truncate text-xs font-semibold text-[#111827]">
                      {mod.title}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#C2410C]"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
