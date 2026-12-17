"use client";

import {
  Activity,
  AlertTriangle,
  Car,
  Gauge,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { TrafficVolumeChart } from "@/components/dashboard/TrafficVolumeChart";
import { VehicleDistributionChart } from "@/components/dashboard/VehicleDistributionChart";
import { CongestionDistributionCard } from "@/components/junctions/CongestionDistributionCard";
import { StaggerGroup, StaggerItem } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import {
  fetchAnalyticsOverview,
  fetchCongestionAnalytics,
  fetchJunctions,
  fetchTrafficTrends,
  fetchVehicleDistribution,
} from "@/lib/api-client";
import {
  buildLiveTimeWindowOptions,
  classifyCongestionLevel,
  formatIstRange,
  formatIstTime,
  mapCategoryDistributionDtos,
  mapCongestionDistributionItems,
  mapTrendBucketDto,
  type LiveTimeWindowId,
} from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  CongestionAnalyticsDto,
  JunctionDto,
  TrafficTrendsDto,
  VehicleDistributionDto,
} from "@/types/api";

type AnalyticsIntervalOption = 15 | 30 | 60 | 1440;

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface LoadedTrafficAnalyticsState {
  junctions: JunctionDto[];
  trends: TrafficTrendsDto;
  vehicleDistribution: VehicleDistributionDto;
  congestion: CongestionAnalyticsDto;
  datasetBounds: { start: string | null; end: string | null };
}

export function TrafficAnalyticsView() {
  const isClient = useIsClient();
  const [junctionId, setJunctionId] = useState<string>("all");
  const [windowId, setWindowId] = useState<LiveTimeWindowId>("all");
  const [intervalMinutes, setIntervalMinutes] =
    useState<AnalyticsIntervalOption>(60);

  const requestKey = `${junctionId}|${windowId}|${intervalMinutes}`;
  const { data: state, error, isLoading, reload } =
    useApiResource<LoadedTrafficAnalyticsState>(requestKey, async (signal) => {
      const [junctionsRes, overviewRes] = await Promise.all([
        fetchJunctions(signal),
        fetchAnalyticsOverview(undefined, signal),
      ]);
      const fullBounds = overviewRes.data.datasetRange;
      const windows = buildLiveTimeWindowOptions(
        fullBounds.start,
        fullBounds.end
      );
      const selectedWin =
        windows.find((w) => w.id === windowId) ?? windows[0];
      const timeParams = {
        ...(selectedWin.start ? { start: selectedWin.start } : {}),
        ...(selectedWin.end ? { end: selectedWin.end } : {}),
      };
      const scopedJunctionId = junctionId !== "all" ? junctionId : undefined;

      const [trendsRes, vehicleDistRes, congestionRes] = await Promise.all([
        fetchTrafficTrends(
          {
            ...timeParams,
            junctionId: scopedJunctionId,
            intervalMinutes,
          },
          signal
        ),
        fetchVehicleDistribution(
          { ...timeParams, junctionId: scopedJunctionId },
          signal
        ),
        fetchCongestionAnalytics(
          {
            ...timeParams,
            junctionId: scopedJunctionId,
            intervalMinutes,
          },
          signal
        ),
      ]);

      return {
        junctions: junctionsRes.data,
        trends: trendsRes.data,
        vehicleDistribution: vehicleDistRes.data,
        congestion: congestionRes.data,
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
    junctionId === "all" && windowId === "all" && intervalMinutes === 60;

  const handleResetFilters = () => {
    setJunctionId("all");
    setWindowId("all");
    setIntervalMinutes(60);
  };

  if (isLoading && !state) {
    return (
      <div className="space-y-6">
        <AnalyticsLoadingState heightClass="h-[92px]" />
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
        title="No analytics data available"
        description="No traffic observations matched your selected scope."
      />
    );
  }

  const { junctions, trends, vehicleDistribution, congestion } = state;
  const selectedJunction =
    junctionId !== "all"
      ? junctions.find((j) => j.id === junctionId) ?? null
      : null;
  const selectedScopeLabel = selectedJunction
    ? `${selectedJunction.name} (${selectedJunction.code})`
    : `All Demo Junctions (${junctions.length})`;

  const periodRangeIst = formatIstRange(
    vehicleDistribution.observationPeriod.start ?? state.datasetBounds.start,
    vehicleDistribution.observationPeriod.end ?? state.datasetBounds.end
  );

  const trendBuckets = trends.buckets.map(mapTrendBucketDto);
  const totalTrendVehicles = trendBuckets.reduce(
    (sum, b) => sum + b.totalVehicles,
    0
  );
  const categories = mapCategoryDistributionDtos(vehicleDistribution.categories);

  const speeds = trends.buckets
    .map((b) => b.averageSpeedKmh)
    .filter((s): s is number => s !== null && !Number.isNaN(s));
  const avgSpeedKmh =
    speeds.length > 0
      ? speeds.reduce((sum, s) => sum + s, 0) / speeds.length
      : null;

  const levelDist = congestion.summary.levelDistribution;
  const congestionDistItems = mapCongestionDistributionItems(levelDist);
  const totalObsLevels =
    levelDist.low + levelDist.moderate + levelDist.high + levelDist.severe;

  const congestionChartData = congestion.timeSeries.map((point) => ({
    labelIst: formatIstTime(point.bucketStart),
    rangeLabelIst: formatIstRange(point.bucketStart, point.bucketEnd),
    averageCongestionIndex: point.averageCongestionIndex,
    maxCongestionIndex: point.maxCongestionIndex,
    observationCount: point.observationCount,
  }));

  return (
    <div className="space-y-6">
      {error ? (
        <AnalyticsErrorState
          title="Unable to refresh traffic analytics"
          code={error.code}
          message={error.message}
          onRetry={reload}
        />
      ) : null}

      {/* Filter Controls */}
      <section
        aria-label="Traffic analytics filters"
        className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="ta-junction-select"
                className="text-xs font-semibold text-[#111827]"
              >
                Junction Scope
              </label>
              <select
                id="ta-junction-select"
                value={junctionId}
                onChange={(e) => setJunctionId(e.target.value)}
                className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
              >
                <option value="all">
                  All Demo Junctions ({junctions.length})
                </option>
                {junctions.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="ta-window-select"
                className="text-xs font-semibold text-[#111827]"
              >
                Observation Period
              </label>
              <select
                id="ta-window-select"
                value={windowId}
                onChange={(e) =>
                  setWindowId(e.target.value as LiveTimeWindowId)
                }
                className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
              >
                {windowOptions.map((win) => (
                  <option key={win.id} value={win.id}>
                    {win.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span
                id="ta-interval-label"
                className="text-xs font-semibold text-[#111827]"
              >
                Time-Series Granularity
              </span>
              <div
                role="group"
                aria-labelledby="ta-interval-label"
                className="grid h-9 grid-cols-4 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5"
              >
                {(
                  [
                    { value: 15, label: "15m" },
                    { value: 30, label: "30m" },
                    { value: 60, label: "60m" },
                    { value: 1440, label: "Daily" },
                  ] as const
                ).map((opt) => {
                  const selected = intervalMinutes === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setIntervalMinutes(opt.value)}
                      className={`rounded-md text-xs font-semibold transition-all ${
                        selected
                          ? "bg-[#171717] text-white shadow-xs"
                          : "text-[#64748B] hover:text-[#111827]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isDefaultFilters}
            onClick={handleResetFilters}
            className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
              isDefaultFilters
                ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] text-[#94A3B8]"
                : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C]"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            label="Total Vehicles Observed"
            value={vehicleDistribution.totalVehicles.toLocaleString("en-US")}
            unit="vehicles"
            context={`PCU Equivalent: ${vehicleDistribution.totalPcu.toLocaleString(
              "en-US",
              { maximumFractionDigits: 1 }
            )} · ${periodRangeIst}`}
            badgeText="Simulated"
            tone="brand"
            icon={<Car className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />}
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Average Congestion Index"
            value={
              congestion.summary.averageCongestionIndex !== null
                ? congestion.summary.averageCongestionIndex.toFixed(2)
                : "N/A"
            }
            unit={
              congestion.summary.maxCongestionIndex !== null
                ? `peak ${congestion.summary.maxCongestionIndex.toFixed(2)}`
                : ""
            }
            context={`Across ${congestion.summary.observationCount.toLocaleString(
              "en-US"
            )} interval observations.`}
            badgeText="Congestion"
            tone="moderate"
            icon={
              <Activity className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Average Corridor Speed"
            value={avgSpeedKmh !== null ? avgSpeedKmh.toFixed(1) : "N/A"}
            unit={avgSpeedKmh !== null ? "km/h" : ""}
            context="Estimated synthetic interval speed derived from capacity utilization."
            badgeText="Simulated Speed"
            tone="neutral"
            icon={<Gauge className="h-4 w-4 text-[#111827]" aria-hidden="true" />}
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Peak Congestion Node"
            value={
              congestion.summary.mostCongestedJunction
                ? congestion.summary.mostCongestedJunction.averageCongestionIndex.toFixed(
                    2
                  )
                : "N/A"
            }
            unit="avg idx"
            context={
              congestion.summary.mostCongestedJunction
                ? `${congestion.summary.mostCongestedJunction.junctionName} (${congestion.summary.mostCongestedJunction.junctionCode})`
                : "No observations in current filter scope."
            }
            badgeText="Hotspot"
            tone="high"
            icon={
              <AlertTriangle
                className="h-4 w-4 text-[#DC2626]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Volume Trends + 7-Class Distribution */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TrafficVolumeChart
            buckets={trendBuckets}
            intervalMinutes={intervalMinutes === 1440 ? 60 : intervalMinutes}
            selectedScopeLabel={selectedScopeLabel}
            totalReconciledVehicles={totalTrendVehicles}
            onResetFilters={handleResetFilters}
          />
        </div>
        <div className="xl:col-span-4">
          <VehicleDistributionChart
            categories={categories}
            totalVehicles={vehicleDistribution.totalVehicles}
            observationPeriodLabel={periodRangeIst}
            onResetFilters={handleResetFilters}
          />
        </div>
      </section>

      {/* Congestion Time-Series & Observation Tier Breakdown */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                  Congestion Index Timeline
                </h3>
                <Badge tone="high">Avg &amp; Max Index</Badge>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                Thresholds: Low &lt; 0.50 &middot; Moderate 0.50–0.79 &middot;
                High 0.80–0.99 &middot; Severe &ge; 1.00
              </p>
            </div>
            {trends.partialBucketsExcluded > 0 ? (
              <Badge tone="neutral">
                {trends.partialBucketsExcluded} partial bucket excluded
              </Badge>
            ) : null}
          </div>

          <div className="mt-4">
            {congestionChartData.length === 0 ? (
              <AnalyticsEmptyState
                title="No congestion time-series buckets"
                description="Try selecting a wider observation window or smaller interval."
                onResetFilters={handleResetFilters}
              />
            ) : !isClient ? (
              <AnalyticsLoadingState heightClass="h-[260px]" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={congestionChartData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="congFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#DC2626" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#DC2626" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis
                      dataKey="labelIst"
                      tick={{ fontSize: 11, fill: "#64748B" }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      domain={[0, "auto"]}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) {
                          return null;
                        }
                        const d = payload[0].payload as (typeof congestionChartData)[number];
                        return (
                          <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs shadow-md">
                            <div className="font-semibold text-[#111827]">
                              {d.rangeLabelIst}
                            </div>
                            <div className="mt-1.5 flex justify-between gap-4">
                              <span className="text-[#64748B]">Avg Index</span>
                              <span className="font-mono font-bold text-[#DC2626]">
                                {d.averageCongestionIndex.toFixed(2)}
                              </span>
                            </div>
                            <div className="mt-1 flex justify-between gap-4">
                              <span className="text-[#64748B]">Peak Index</span>
                              <span className="font-mono font-semibold text-[#111827]">
                                {d.maxCongestionIndex.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="averageCongestionIndex"
                      stroke="#DC2626"
                      strokeWidth={2}
                      fill="url(#congFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-4">
          <CongestionDistributionCard
            items={congestionDistItems}
            totalJunctions={totalObsLevels}
            observationPeriodLabel={periodRangeIst}
          />
        </div>
      </section>

      {/* Junction Congestion Breakdown Table */}
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-[#111827]">
              Junction-Wise Congestion Matrix
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Interval severity counts and average vs. peak congestion ratios by junction
            </p>
          </div>
          <Badge tone="neutral">{congestion.junctionSummaries.length} junctions</Badge>
        </div>

        {congestion.junctionSummaries.length === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No junction congestion rows"
              description="Adjust filters or generate simulated observations first."
              onResetFilters={handleResetFilters}
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-xs font-semibold text-[#64748B]">
                  <th className="pb-2.5 pr-3">Junction</th>
                  <th className="pb-2.5 pr-3 text-right">Observations</th>
                  <th className="pb-2.5 pr-3 text-right">Avg Index</th>
                  <th className="pb-2.5 pr-3">Avg Level</th>
                  <th className="pb-2.5 pr-3 text-right">Peak Index</th>
                  <th className="pb-2.5 text-right">L / M / H / S Intervals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {congestion.junctionSummaries.map((row) => (
                  <tr key={row.junctionId} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#111827]">
                        {row.junctionName}
                      </div>
                      <div className="font-mono text-xs text-[#64748B]">
                        {row.junctionCode} &middot; {row.corridor ?? "Demo Corridor"}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {row.observationCount}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                      {row.averageCongestionIndex.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <CongestionBadge
                        level={classifyCongestionLevel(row.averageCongestionIndex)}
                      />
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {row.maxCongestionIndex.toFixed(2)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums text-[#475569]">
                      {row.levelDistribution.low} / {row.levelDistribution.moderate} /{" "}
                      {row.levelDistribution.high} / {row.levelDistribution.severe}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
