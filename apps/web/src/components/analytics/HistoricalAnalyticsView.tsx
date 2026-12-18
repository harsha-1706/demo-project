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
import { KpiCard } from "@/components/dashboard/KpiCard";
import {
  RevealSection,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { HISTORICAL_DATE_PRESETS } from "@/data/simulated-analytics";
import { computeHistoricalAnalyticsView } from "@/lib/analytics-transforms";
import type {
  HistoricalAggregationInterval,
  HistoricalDatasetArchive,
  HistoricalDatePresetId,
  HistoricalFilterState,
  VehicleCategoryCode,
} from "@/types/traffic";

interface HistoricalAnalyticsViewProps {
  archive: HistoricalDatasetArchive;
}

export function HistoricalAnalyticsView({
  archive,
}: HistoricalAnalyticsViewProps) {
  const defaultComparisonIds = archive.junctions
    .slice(0, 3)
    .map((j) => j.id);

  const defaultFilters: HistoricalFilterState = {
    presetId: "last_7_days",
    startDateIst: "2026-12-11",
    endDateIst: "2026-12-17",
    junctionId: "all",
    categoryCode: "all",
    intervalMinutes: 60,
    comparisonJunctionIds: defaultComparisonIds,
    tableSortBy: "timestamp",
    tableSortOrder: "desc",
    tablePage: 1,
  };

  const [filters, setFilters] = useState<HistoricalFilterState>(defaultFilters);

  const isDefaultFilters =
    filters.presetId === defaultFilters.presetId &&
    filters.startDateIst === defaultFilters.startDateIst &&
    filters.endDateIst === defaultFilters.endDateIst &&
    filters.junctionId === defaultFilters.junctionId &&
    filters.categoryCode === defaultFilters.categoryCode &&
    filters.intervalMinutes === defaultFilters.intervalMinutes;

  const view = useMemo(
    () => computeHistoricalAnalyticsView(archive, filters),
    [archive, filters]
  );

  const handleResetFilters = () => setFilters(defaultFilters);

  const handleSelectPreset = (
    presetId: Exclude<HistoricalDatePresetId, "custom">
  ) => {
    const preset = HISTORICAL_DATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setFilters((prev) => ({
      ...prev,
      presetId,
      startDateIst: preset.startDateIst,
      endDateIst: preset.endDateIst,
      intervalMinutes:
        presetId === "latest_day"
          ? 60
          : presetId === "all_14_days"
            ? 1440
            : 60,
      tablePage: 1,
    }));
  };

  const intervalUnitLabel =
    filters.intervalMinutes === 1440
      ? "per day"
      : `per ${filters.intervalMinutes}m`;

  return (
    <div className="space-y-6">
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
                  {archive.availableStartDateIst} to {archive.availableEndDateIst}{" "}
                  IST
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                {archive.provenance.sourceNote}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-[#64748B] tabular-nums sm:shrink-0">
            Selected: {filters.startDateIst} to {filters.endDateIst}
          </span>
        </section>
      </RevealSection>

      {/* Historical Filter Bar */}
      <HistoricalFiltersBar
        junctions={archive.junctions}
        availableStartDateIst={archive.availableStartDateIst}
        availableEndDateIst={archive.availableEndDateIst}
        datePresets={HISTORICAL_DATE_PRESETS}
        filters={filters}
        validation={view.validation}
        isDefaultFilters={isDefaultFilters}
        onSelectPreset={handleSelectPreset}
        onChangeStartDate={(startDateIst) =>
          setFilters((prev) => ({
            ...prev,
            presetId: "custom",
            startDateIst,
            tablePage: 1,
          }))
        }
        onChangeEndDate={(endDateIst) =>
          setFilters((prev) => ({
            ...prev,
            presetId: "custom",
            endDateIst,
            tablePage: 1,
          }))
        }
        onChangeJunction={(junctionId) =>
          setFilters((prev) => ({ ...prev, junctionId, tablePage: 1 }))
        }
        onChangeCategory={(categoryCode: "all" | VehicleCategoryCode) =>
          setFilters((prev) => ({ ...prev, categoryCode, tablePage: 1 }))
        }
        onChangeInterval={(intervalMinutes: HistoricalAggregationInterval) =>
          setFilters((prev) => ({ ...prev, intervalMinutes, tablePage: 1 }))
        }
        onReset={handleResetFilters}
      />

      {/* Four Historical Summary KPI Cards */}
      <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            label="Total Observed Vehicles"
            value={view.summary.totalObservedVehicles.toLocaleString("en-US")}
            unit="vehicles"
            context={`${view.selectedScopeLabel} · ${view.selectedCategoryLabel}`}
            badgeText="Simulated"
            tone="brand"
            icon={<Car className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />}
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Average per Interval"
            value={view.summary.averageVehiclesPerInterval.toLocaleString("en-US")}
            unit={intervalUnitLabel}
            context={`Computed across ${view.summary.intervalCount} non-empty buckets (${view.summary.observedDaysCount} days).`}
            badgeText="Aggregated"
            tone="neutral"
            icon={
              <Activity className="h-4 w-4 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Busiest Observed Period"
            value={view.summary.busiestPeriodVehicles.toLocaleString("en-US")}
            unit="vehicles"
            context={
              view.summary.busiestPeriodLabel ??
              "No peak period in current selection."
            }
            badgeText="Peak Bucket"
            tone="brand"
            icon={
              <Flame className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Highest-Volume Junction"
            value={
              view.summary.highestVolumeJunction
                ? view.summary.highestVolumeJunction.vehicles.toLocaleString(
                    "en-US"
                  )
                : "0"
            }
            unit="vehicles"
            context={
              view.summary.highestVolumeJunction
                ? `${view.summary.highestVolumeJunction.name} (${view.summary.highestVolumeJunction.code})`
                : "No junction observations in selection."
            }
            badgeText="Top Volume"
            tone="neutral"
            icon={
              <Award className="h-4 w-4 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Primary Historical Trend Chart */}
      <HistoricalTrendChart
        points={view.trendPoints}
        intervalMinutes={filters.intervalMinutes}
        scopeLabel={view.selectedScopeLabel}
        categoryLabel={view.selectedCategoryLabel}
        totalObservedVehicles={view.summary.totalObservedVehicles}
        onResetFilters={handleResetFilters}
      />

      {/* Peak-Hour Analysis & Vehicle Category Trends */}
      <section
        aria-label="Peak hour and vehicle composition trends"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        <div className="xl:col-span-5">
          <PeakHourAnalysisChart
            hours={view.peakHours}
            isSingleDayView={view.isSingleDayView}
            scopeLabel={view.selectedScopeLabel}
            onResetFilters={handleResetFilters}
          />
        </div>
        <div className="xl:col-span-7">
          <VehicleCategoryTrendsChart
            points={view.trendPoints}
            selectedCategory={filters.categoryCode}
            totalObservedVehicles={view.summary.totalObservedVehicles}
            onResetFilters={handleResetFilters}
          />
        </div>
      </section>

      {/* Junction Trend Comparison */}
      <JunctionTrendComparisonChart
        junctions={archive.junctions}
        columns={view.comparisonSeries.columns}
        activeJunctionIds={view.comparisonSeries.activeJunctionIds}
        isSingleJunctionScope={filters.junctionId !== "all"}
        onToggleComparisonJunction={(jId) =>
          setFilters((prev) => {
            const exists = prev.comparisonJunctionIds.includes(jId);
            const nextIds = exists
              ? prev.comparisonJunctionIds.filter((x) => x !== jId)
              : [...prev.comparisonJunctionIds, jId];
            return { ...prev, comparisonJunctionIds: nextIds };
          })
        }
        onResetFilters={handleResetFilters}
      />

      {/* Congestion History Heatmap */}
      <CongestionHeatmap
        columns={view.heatmap.columns}
        rows={view.heatmap.rows}
        hasCongestionData={view.heatmap.hasCongestionData}
        onResetFilters={handleResetFilters}
      />

      {/* Period Comparison & Deterministic Summary Insights */}
      <PeriodComparisonAndInsights
        comparison={view.periodComparison}
        insights={view.insights}
      />

      {/* Detailed Historical Observation Table */}
      <HistoricalObservationTable
        rows={view.table.rows}
        totalRows={view.table.totalRows}
        currentPage={view.table.currentPage}
        totalPages={view.table.totalPages}
        sortBy={filters.tableSortBy}
        sortOrder={filters.tableSortOrder}
        onToggleSort={(col) =>
          setFilters((prev) => ({
            ...prev,
            tableSortBy: col,
            tableSortOrder:
              prev.tableSortBy === col && prev.tableSortOrder === "desc"
                ? "asc"
                : "desc",
            tablePage: 1,
          }))
        }
        onChangePage={(tablePage) =>
          setFilters((prev) => ({ ...prev, tablePage }))
        }
        onResetFilters={handleResetFilters}
      />
    </div>
  );
}
