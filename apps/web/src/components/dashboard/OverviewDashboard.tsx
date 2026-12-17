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
import { JunctionSummary } from "@/components/dashboard/JunctionSummary";
import { KpiCard } from "@/components/dashboard/KpiCard";
import {
  ObservationFilters,
  type LiveObservationFilterState,
} from "@/components/dashboard/ObservationFilters";
import { TrafficVolumeChart } from "@/components/dashboard/TrafficVolumeChart";
import { VehicleDistributionChart } from "@/components/dashboard/VehicleDistributionChart";
import {
  RevealSection,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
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
    title: "Traffic Analytics",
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
      <AnalyticsErrorState
        code={error.code}
        message={error.message}
        onRetry={reload}
      />
    );
  }

  if (!state) {
    return (
      <AnalyticsEmptyState
        title="No overview data returned"
        description="The backend returned no traffic analytics payload."
      />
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

  return (
    <div className="space-y-6">
      {error ? (
        <AnalyticsErrorState
          title="Background refresh failed"
          code={error.code}
          message={error.message}
          onRetry={reload}
        />
      ) : null}

      {/* Row 1A — Simulated Provenance Notice & Congestion Legend */}
      <RevealSection>
        <section
          aria-label="Simulation notice and congestion severity legend"
          className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FED7AA] bg-[#FFF0E5]">
              <Info className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#111827]">
                  Simulated Mobility Analytics &middot; Live REST API
                </span>
                <Badge tone="brand">
                  {overview.totalObservations.toLocaleString("en-US")} observations
                </Badge>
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
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                All metrics below are fetched live from Express REST APIs backed by
                synthetic demo traffic records in Supabase PostgreSQL — not live
                CCTV or real-world Bengaluru telemetry.
              </p>
            </div>
          </div>

          <div
            aria-label="Congestion severity legend"
            className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3 sm:shrink-0 sm:border-t-0 sm:pt-0"
          >
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-xs font-medium text-[#15803D]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              Low
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1 text-xs font-medium text-[#B45309]">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />
              Moderate
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2 py-1 text-xs font-medium text-[#B91C1C]">
              <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
              High / Severe
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-1 text-xs font-medium text-[#6D28D9]">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              Predicted
            </span>
          </div>
        </section>
      </RevealSection>

      {/* Row 1B — Live Observation Filters */}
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

      {/* Row 2 — Four Live KPI Cards */}
      <section aria-labelledby="kpi-section-heading">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="kpi-section-heading"
              className="text-base font-semibold tracking-tight text-[#111827]"
            >
              Key Mobility Indicators
            </h2>
            <p className="text-xs text-[#64748B]">
              Scope: {selectedJunctionLabel} &middot; {observationPeriodRangeIst}
            </p>
          </div>
        </div>

        <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <KpiCard
              label="Total Observed Vehicles"
              value={totalObservedVehicles.toLocaleString("en-US")}
              unit="vehicles"
              context={`Total PCU: ${totalPcu.toLocaleString("en-US", {
                maximumFractionDigits: 1,
              })} across ${selectedJunctionLabel}.`}
              badgeText="Simulated Data"
              tone="brand"
              icon={
                <Car className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              }
              footer={
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>Observation window</span>
                  <span className="font-mono font-medium text-[#111827] tabular-nums">
                    {observationPeriodRangeIst}
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem>
            <KpiCard
              label="Active Junctions"
              value={String(
                selectedJunction ? 1 : overview.observedJunctionCount || junctions.length
              )}
              unit={
                (selectedJunction ? 1 : junctions.length) === 1
                  ? "junction"
                  : "junctions"
              }
              context={`Total network nodes in Supabase: ${overview.totalJunctions}.`}
              badgeText="Active Scope"
              tone="neutral"
              icon={
                <MapPin className="h-4 w-4 text-[#111827]" aria-hidden="true" />
              }
              footer={
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>Avg Congestion Index</span>
                  <span className="font-mono font-medium text-[#111827] tabular-nums">
                    {overview.averageCongestionIndex !== null
                      ? overview.averageCongestionIndex.toFixed(2)
                      : "Unavailable"}
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem>
            <KpiCard
              label="High / Severe Junctions"
              value={String(highCongestionJunctionsCount)}
              unit={highCongestionJunctionsCount === 1 ? "junction" : "junctions"}
              context={
                overview.mostCongestedJunction
                  ? `Most congested: ${overview.mostCongestedJunction.junctionName} (${overview.mostCongestedJunction.averageCongestionIndex.toFixed(
                      2
                    )})`
                  : "No congestion observations recorded in range."
              }
              badgeText="Congestion"
              tone="high"
              icon={
                <AlertTriangle
                  className="h-4 w-4 text-[#DC2626]"
                  aria-hidden="true"
                />
              }
              footer={
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="text-[#B91C1C]">
                    {highCongestionJunctionsCount} High
                  </span>
                  <span className="text-[#94A3B8]">&middot;</span>
                  <span className="text-[#B45309]">
                    {moderateCongestionJunctionsCount} Moderate
                  </span>
                  <span className="text-[#94A3B8]">&middot;</span>
                  <span className="text-[#15803D]">
                    {lowCongestionJunctionsCount} Low
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem>
            <KpiCard
              label="Next 30-Minute Forecast"
              value={
                latestForecastTotal !== null
                  ? latestForecastTotal.toLocaleString("en-US")
                  : "Pending"
              }
              unit={latestForecastTotal !== null ? "vehicles" : ""}
              context="Statistical baseline prediction computed from simulated observations."
              badgeText="Predicted (Sim Basis)"
              tone="forecast"
              icon={
                <TrendingUp
                  className="h-4 w-4 text-[#7C3AED]"
                  aria-hidden="true"
                />
              }
              footer={
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span className="truncate pr-2 font-medium text-[#6D28D9]">
                    {latestForecastWindowIst}
                  </span>
                  <Link
                    href="/forecasting"
                    className="shrink-0 font-semibold text-[#6D28D9] underline-offset-2 hover:underline"
                  >
                    Open Forecast
                  </Link>
                </div>
              }
            />
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* Row 3 — Primary Analytics */}
      <section
        aria-label="Primary traffic analytics"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        <div className="xl:col-span-8">
          <TrafficVolumeChart
            buckets={trendBuckets}
            intervalMinutes={filters.intervalMinutes}
            selectedScopeLabel={selectedJunctionLabel}
            totalReconciledVehicles={totalReconciledTrendVehicles}
            onResetFilters={handleResetFilters}
          />
        </div>
        <div className="xl:col-span-4">
          <VehicleDistributionChart
            categories={categoryItems}
            totalVehicles={totalReconciledCategoryVehicles}
            observationPeriodLabel={observationPeriodRangeIst}
            onResetFilters={handleResetFilters}
          />
        </div>
      </section>

      {/* Row 4 — Supporting Analytics */}
      <section
        aria-label="Supporting analytics"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        <div className="xl:col-span-7">
          <JunctionSummary
            rows={scopedJunctionRows}
            sortOrder={filters.junctionSort}
            onToggleSort={() =>
              setFilters((prev) => ({
                ...prev,
                junctionSort: prev.junctionSort === "desc" ? "asc" : "desc",
              }))
            }
            onSelectJunction={(junctionId) =>
              setFilters((prev) => ({
                ...prev,
                junctionId: prev.junctionId === junctionId ? "all" : junctionId,
              }))
            }
            selectedJunctionId={filters.junctionId}
            onResetFilters={handleResetFilters}
          />
        </div>

        <div className="flex flex-col gap-4 xl:col-span-5">
          <section
            aria-labelledby="observation-summary-heading"
            className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3
                  id="observation-summary-heading"
                  className="text-base font-semibold tracking-tight text-[#111827]"
                >
                  Observation Summary
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  Cross-endpoint reconciliation from live PostgreSQL queries
                </p>
              </div>
              <Badge tone={isReconciled ? "low" : "moderate"}>
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {isReconciled
                    ? "Reconciled"
                    : `${trends.partialBucketsExcluded} partial excluded`}
                </span>
              </Badge>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs">
              <div>
                <dt className="text-[#64748B]">Selected Scope</dt>
                <dd className="mt-0.5 font-semibold text-[#111827]">
                  {selectedJunctionLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Time Window (IST)</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {observationPeriodRangeIst}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Trend Bucket Total</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {totalReconciledTrendVehicles.toLocaleString("en-US")} vehicles
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">7-Class Category Sum</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {totalReconciledCategoryVehicles.toLocaleString("en-US")}{" "}
                  vehicles
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="connected-modules-heading"
            className="flex-1 rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="connected-modules-heading"
                className="text-sm font-semibold text-[#111827]"
              >
                Connected Mobility Modules
              </h3>
              <Badge tone="low">Live API</Badge>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5">
              {CONNECTED_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.id}
                    href={mod.href}
                    className="group flex flex-col justify-between rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 transition-colors hover:border-[#FF6B00]/50 hover:bg-[#FFF0E5]/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                        <Icon
                          className="h-3.5 w-3.5 shrink-0 text-[#C2410C]"
                          aria-hidden="true"
                        />
                        <span>{mod.title}</span>
                      </span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#C2410C]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                      {mod.description}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
