"use client";

import {
  AlertTriangle,
  Award,
  Car,
  MapPin,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { CongestionDistributionCard } from "@/components/junctions/CongestionDistributionCard";
import { JunctionComparisonChart } from "@/components/junctions/JunctionComparisonChart";
import { JunctionDetailPanel } from "@/components/junctions/JunctionDetailPanel";
import { JunctionRankingTable } from "@/components/junctions/JunctionRankingTable";
import {
  CorridorLeafletMap,
  type MapJunctionNode,
} from "@/components/maps/CorridorLeafletMap";
import {
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import {
  fetchAnalyticsOverview,
  fetchCongestionAnalytics,
  fetchJunctionAnalytics,
  fetchJunctions,
  fetchTrafficTrends,
} from "@/lib/api-client";
import {
  buildLiveTimeWindowOptions,
  formatIstRange,
  mapCategoryDistributionDtos,
  mapCongestionDistributionItems,
  mapJunctionCongestionSummaryToOverviewRow,
  mapTrendBucketDto,
  type LiveTimeWindowId,
} from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  CongestionAnalyticsDto,
  JunctionAnalyticsDto,
  JunctionDto,
  TrafficTrendsDto,
} from "@/types/api";
import type {
  AggregationIntervalMinutes,
  CongestionFilterValue,
  JunctionDetailView,
  JunctionOverviewRow,
} from "@/types/traffic";

interface LiveJunctionFilters {
  windowId: LiveTimeWindowId;
  intervalMinutes: AggregationIntervalMinutes;
  searchQuery: string;
  congestionFilter: CongestionFilterValue;
  sortBy: "volume" | "name";
  sortOrder: "desc" | "asc";
  selectedJunctionId: string | null;
}

const DEFAULT_FILTERS: LiveJunctionFilters = {
  windowId: "all",
  intervalMinutes: 30,
  searchQuery: "",
  congestionFilter: "all",
  sortBy: "volume",
  sortOrder: "desc",
  selectedJunctionId: null,
};

interface LoadedJunctionState {
  junctions: JunctionDto[];
  congestion: CongestionAnalyticsDto;
  junctionStats: JunctionAnalyticsDto[];
  detailTrends: TrafficTrendsDto | null;
  detailJunctionId: string | null;
  datasetBounds: { start: string | null; end: string | null };
}

export function JunctionMonitoringView() {
  const [filters, setFilters] = useState<LiveJunctionFilters>(DEFAULT_FILTERS);

  const requestKey = `${filters.windowId}|${filters.intervalMinutes}|${filters.selectedJunctionId ?? "first"}`;
  const { data: state, error, isLoading, reload } =
    useApiResource<LoadedJunctionState>(requestKey, async (signal) => {
      const [junctionsRes, overviewRes] = await Promise.all([
        fetchJunctions(signal),
        fetchAnalyticsOverview(undefined, signal),
      ]);
      const junctions = junctionsRes.data;
      const fullBounds = overviewRes.data.datasetRange;
      const windows = buildLiveTimeWindowOptions(
        fullBounds.start,
        fullBounds.end
      );
      const selectedWin =
        windows.find((w) => w.id === filters.windowId) ?? windows[0];
      const timeParams = {
        ...(selectedWin.start ? { start: selectedWin.start } : {}),
        ...(selectedWin.end ? { end: selectedWin.end } : {}),
      };

      const [congestionRes, ...perJunctionRes] = await Promise.all([
        fetchCongestionAnalytics(
          {
            ...timeParams,
            intervalMinutes: filters.intervalMinutes,
          },
          signal
        ),
        ...junctions.map((j) =>
          fetchJunctionAnalytics(j.id, timeParams, signal)
        ),
      ]);

      const junctionStats = perJunctionRes.map((r) => r.data);
      const targetDetailId =
        filters.selectedJunctionId &&
        junctions.some((j) => j.id === filters.selectedJunctionId)
          ? filters.selectedJunctionId
          : junctions[0]?.id ?? null;

      let detailTrends: TrafficTrendsDto | null = null;
      if (targetDetailId) {
        const trendRes = await fetchTrafficTrends(
          {
            ...timeParams,
            junctionId: targetDetailId,
            intervalMinutes: filters.intervalMinutes,
          },
          signal
        );
        detailTrends = trendRes.data;
      }

      return {
        junctions,
        congestion: congestionRes.data,
        junctionStats,
        detailTrends,
        detailJunctionId: targetDetailId,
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
    filters.windowId === DEFAULT_FILTERS.windowId &&
    filters.intervalMinutes === DEFAULT_FILTERS.intervalMinutes &&
    filters.searchQuery === DEFAULT_FILTERS.searchQuery &&
    filters.congestionFilter === DEFAULT_FILTERS.congestionFilter &&
    filters.sortBy === DEFAULT_FILTERS.sortBy &&
    filters.sortOrder === DEFAULT_FILTERS.sortOrder;

  const handleResetFilters = () => setFilters(DEFAULT_FILTERS);

  const handleSelectJunction = (junctionId: string) => {
    setFilters((prev) => ({ ...prev, selectedJunctionId: junctionId }));
    const el = document.getElementById("selected-junction-detail");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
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
        title="No junctions returned"
        description="No active demo junctions were returned by the backend API."
      />
    );
  }

  const { junctions, congestion, junctionStats, detailTrends, detailJunctionId } =
    state;
  const observationPeriodRangeIst = formatIstRange(
    congestion.observationPeriod.start ?? state.datasetBounds.start,
    congestion.observationPeriod.end ?? state.datasetBounds.end
  );

  const congestionMap = new Map(
    congestion.junctionSummaries.map((c) => [c.junctionId, c])
  );
  const statsMap = new Map(junctionStats.map((s) => [s.junction.id, s]));
  const scopeTotalVehicles = junctionStats.reduce(
    (sum, s) => sum + s.totalVehicles,
    0
  );

  const allRows: JunctionOverviewRow[] = junctions.map((j) => {
    const stat = statsMap.get(j.id);
    const cong = congestionMap.get(j.id);
    return mapJunctionCongestionSummaryToOverviewRow({
      junction: j,
      congestion: cong,
      observedVehicles: stat?.totalVehicles ?? 0,
      totalScopeVehicles: scopeTotalVehicles,
      averageSpeedKmh: stat?.averageSpeedKmh ?? null,
      observationPeriodLabel: observationPeriodRangeIst,
    });
  });

  const normalizedQuery = filters.searchQuery.trim().toLowerCase();
  const filteredRows = allRows
    .filter((row) => {
      if (normalizedQuery) {
        const match =
          row.name.toLowerCase().includes(normalizedQuery) ||
          row.code.toLowerCase().includes(normalizedQuery) ||
          row.corridor.toLowerCase().includes(normalizedQuery);
        if (!match) return false;
      }
      if (filters.congestionFilter !== "all") {
        if (filters.congestionFilter === "unclassified") {
          return row.congestionLevel === null;
        }
        return row.congestionLevel === filters.congestionFilter;
      }
      return true;
    })
    .sort((a, b) => {
      if (filters.sortBy === "name") {
        return filters.sortOrder === "asc"
          ? a.name.localeCompare(b.name)
          : b.name.localeCompare(a.name);
      }
      return filters.sortOrder === "desc"
        ? b.observedVehicles - a.observedVehicles
        : a.observedVehicles - b.observedVehicles;
    });

  const filteredTotalVehicles = filteredRows.reduce(
    (sum, r) => sum + r.observedVehicles,
    0
  );
  const highestVolumeJunction =
    filteredRows.length > 0
      ? filteredRows.reduce((max, r) =>
          r.observedVehicles > max.observedVehicles ? r : max
        )
      : null;
  const highCongestionCount = filteredRows.filter(
    (r) => r.congestionLevel === "high" || r.congestionLevel === "severe"
  ).length;
  const unclassifiedCount = filteredRows.filter(
    (r) => r.congestionLevel === null
  ).length;

  const levelTotals = {
    low: filteredRows.filter((r) => r.congestionLevel === "low").length,
    moderate: filteredRows.filter((r) => r.congestionLevel === "moderate").length,
    high: filteredRows.filter((r) => r.congestionLevel === "high").length,
    severe: filteredRows.filter((r) => r.congestionLevel === "severe").length,
  };
  const congestionDistribution = mapCongestionDistributionItems(levelTotals);

  const selectedRow =
    filteredRows.find((r) => r.junctionId === detailJunctionId) ??
    filteredRows[0] ??
    null;
  const selectedStat = selectedRow ? statsMap.get(selectedRow.junctionId) : null;

  const selectedDetail: JunctionDetailView | null =
    selectedRow && selectedStat
      ? {
          junction: selectedRow,
          trendBuckets: detailTrends
            ? detailTrends.buckets.map(mapTrendBucketDto)
            : [],
          vehicleDistribution: mapCategoryDistributionDtos(
            selectedStat.vehicleCategoryDistribution
          ),
          turningSummary: {
            left: selectedStat.turningMovementDistribution.left.count,
            straight: selectedStat.turningMovementDistribution.straight.count,
            right: selectedStat.turningMovementDistribution.right.count,
            totalClassified:
              selectedStat.turningMovementDistribution.totalMovements,
            leftShare:
              selectedStat.turningMovementDistribution.left.percentageShare,
            straightShare:
              selectedStat.turningMovementDistribution.straight.percentageShare,
            rightShare:
              selectedStat.turningMovementDistribution.right.percentageShare,
          },
        }
      : null;

  const junctionLookup = new Map(junctions.map((j) => [j.id, j]));
  const mapNodes: MapJunctionNode[] = filteredRows.map((row) => {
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

  return (
    <div className="space-y-5">
      {error ? (
        <AnalyticsErrorState
          title="Unable to refresh junction metrics"
          code={error.code}
          message={error.message}
          onRetry={reload}
        />
      ) : null}

      {/* Row 1 — Observation Period & Granularity Controls */}
      <section
        aria-label="Junction monitoring observation filters"
        className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="jm-window-select"
                className="text-xs font-semibold text-[#111827]"
              >
                Observation Period
              </label>
              <select
                id="jm-window-select"
                value={filters.windowId}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    windowId: e.target.value as LiveTimeWindowId,
                  }))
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
                id="jm-interval-label"
                className="text-xs font-semibold text-[#111827]"
              >
                Detail Trend Interval
              </span>
              <div
                role="group"
                aria-labelledby="jm-interval-label"
                className="grid h-9 grid-cols-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5"
              >
                {([15, 30, 60] as AggregationIntervalMinutes[]).map((val) => {
                  const active = filters.intervalMinutes === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          intervalMinutes: val,
                        }))
                      }
                      className={`rounded-md text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                        active
                          ? "bg-[#171717] text-white shadow-xs"
                          : "text-[#64748B] hover:text-[#111827]"
                      }`}
                    >
                      {val} min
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
            className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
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

      {/* Row 2 — Junction Monitoring KPI Cards */}
      <StaggerGroup className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 01"
            label="Monitored Junctions"
            value={String(filteredRows.length)}
            unit={filteredRows.length === 1 ? "node" : "nodes"}
            context="Active corridor intersections matching filters"
            tone="neutral"
            icon={
              <MapPin className="h-3.5 w-3.5 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 02"
            label="Total Observed"
            value={filteredTotalVehicles.toLocaleString("en-US")}
            unit="vehicles"
            context={`Corridor throughput (${observationPeriodRangeIst})`}
            tone="brand"
            icon={<Car className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />}
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 03"
            label="Highest-Volume Node"
            value={
              highestVolumeJunction
                ? highestVolumeJunction.observedVehicles.toLocaleString("en-US")
                : "0"
            }
            unit="vehicles"
            context={
              highestVolumeJunction
                ? `${highestVolumeJunction.name} (${highestVolumeJunction.code})`
                : "No junction selected"
            }
            tone="brand"
            icon={
              <Award className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 04"
            label="High Congestion"
            value={String(highCongestionCount)}
            unit={highCongestionCount === 1 ? "junction" : "junctions"}
            isAlert={highCongestionCount > 0}
            context={
              unclassifiedCount > 0
                ? `${unclassifiedCount} unclassified in scope`
                : "Classified by backend congestion index"
            }
            tone="high"
            icon={
              <AlertTriangle
                className="h-3.5 w-3.5 text-[#DC2626]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Row 3 — Geographic Junction Explorer (Map + Selected Inspector) */}
      <section
        aria-label="Geographic junction explorer and active inspector"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 xl:col-span-7">
          <div className="mb-3">
            <h2 className="text-base font-bold tracking-tight text-[#111827]">
              Geographic Junction Explorer
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Click any Bengaluru corridor marker to inspect congestion, volume trends, and vehicle split.
            </p>
          </div>
          <CorridorLeafletMap
            nodes={mapNodes}
            selectedJunctionId={selectedDetail?.junction.junctionId ?? null}
            onSelectJunction={handleSelectJunction}
            heightClass="h-[360px]"
          />
        </div>

        <div className="xl:col-span-5">
          {selectedDetail ? (
            <JunctionDetailPanel
              detail={selectedDetail}
              intervalMinutes={filters.intervalMinutes}
              onResetFilters={handleResetFilters}
              mode="summary"
            />
          ) : (
            <AnalyticsEmptyState
              title="No junction selected"
              description="Select an active corridor junction on the map or reset search filters."
              onResetFilters={handleResetFilters}
            />
          )}
        </div>
      </section>

      {selectedDetail ? (
        <ScrollReveal>
          <JunctionDetailPanel
            detail={selectedDetail}
            intervalMinutes={filters.intervalMinutes}
            onResetFilters={handleResetFilters}
            mode="charts"
          />
        </ScrollReveal>
      ) : null}

      {/* Row 4 — Volume Comparison & Compact Severity Distribution */}
      <ScrollReveal>
        <section
          aria-label="Junction comparison and severity summary"
          className="grid grid-cols-1 gap-4 xl:grid-cols-12"
        >
          <div className="xl:col-span-8">
            <JunctionComparisonChart
              rows={filteredRows}
              selectedJunctionId={selectedDetail?.junction.junctionId ?? null}
              observationPeriodLabel={observationPeriodRangeIst}
              onSelectJunction={handleSelectJunction}
              onResetFilters={handleResetFilters}
            />
          </div>
          <div className="xl:col-span-4">
            <CongestionDistributionCard
              items={congestionDistribution}
              totalJunctions={filteredRows.length}
              observationPeriodLabel={observationPeriodRangeIst}
            />
          </div>
        </section>
      </ScrollReveal>

      {/* Row 5 — Interactive Junction Ranking Table */}
      <ScrollReveal delay={0.07}>
        <JunctionRankingTable
          rows={filteredRows}
          selectedJunctionId={selectedDetail?.junction.junctionId ?? null}
          searchQuery={filters.searchQuery}
          congestionFilter={filters.congestionFilter}
          sortBy={filters.sortBy}
          sortOrder={filters.sortOrder}
          onChangeSearch={(searchQuery) =>
            setFilters((prev) => ({ ...prev, searchQuery }))
          }
          onChangeCongestionFilter={(congestionFilter) =>
            setFilters((prev) => ({ ...prev, congestionFilter }))
          }
          onToggleSort={(column) =>
            setFilters((prev) => ({
              ...prev,
              sortBy: column,
              sortOrder:
                prev.sortBy === column && prev.sortOrder === "desc"
                  ? "asc"
                  : "desc",
            }))
          }
          onSelectJunction={handleSelectJunction}
          onResetFilters={handleResetFilters}
        />
      </ScrollReveal>
    </div>
  );
}
