"use client";

import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  GitFork,
  History,
  Info,
  MapPin,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState, type ComponentType } from "react";
import { JunctionSummary } from "@/components/dashboard/JunctionSummary";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { ObservationFilters } from "@/components/dashboard/ObservationFilters";
import { TrafficVolumeChart } from "@/components/dashboard/TrafficVolumeChart";
import { VehicleDistributionChart } from "@/components/dashboard/VehicleDistributionChart";
import {
  RevealSection,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { computeDashboardAnalytics } from "@/lib/analytics-transforms";
import type {
  AggregationIntervalMinutes,
  DashboardAnalyticsDataset,
  ObservationFilterState,
  ObservationWindowId,
  UpcomingModuleCard,
  UpcomingModuleIcon,
} from "@/types/traffic";

const DEFAULT_FILTERS: ObservationFilterState = {
  junctionId: "all",
  windowId: "full",
  intervalMinutes: 30,
  junctionSort: "desc",
};

const UPCOMING_ICONS: Record<
  UpcomingModuleIcon,
  ComponentType<{ className?: string }>
> = {
  turning: GitFork,
  historical: History,
  forecasting: TrendingUp,
  simulation: SlidersHorizontal,
};

interface OverviewDashboardProps {
  dataset: DashboardAnalyticsDataset;
  upcomingModules: readonly UpcomingModuleCard[];
}

export function OverviewDashboard({
  dataset,
  upcomingModules,
}: OverviewDashboardProps) {
  const [filters, setFilters] =
    useState<ObservationFilterState>(DEFAULT_FILTERS);

  const isDefaultFilters =
    filters.junctionId === DEFAULT_FILTERS.junctionId &&
    filters.windowId === DEFAULT_FILTERS.windowId &&
    filters.intervalMinutes === DEFAULT_FILTERS.intervalMinutes &&
    filters.junctionSort === DEFAULT_FILTERS.junctionSort;

  const computed = useMemo(
    () => computeDashboardAnalytics(dataset, filters),
    [dataset, filters]
  );

  const { provenance } = dataset;
  const { summary } = computed;

  const isReconciled =
    summary.totalObservedVehicles ===
      computed.totalReconciledCategoryVehicles &&
    summary.totalObservedVehicles === computed.totalReconciledTrendVehicles;

  const handleResetFilters = () => setFilters(DEFAULT_FILTERS);

  return (
    <div className="space-y-6">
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
                  Simulated Mobility Analytics
                </span>
                <Badge tone="brand">{provenance.observationIntervalLabel}</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                {provenance.sourceNote}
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
              High
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-1 text-xs font-medium text-[#6D28D9]">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              Forecasting
            </span>
          </div>
        </section>
      </RevealSection>

      {/* Row 1B — Functional Observation Filters */}
      <ObservationFilters
        junctions={dataset.junctions}
        filters={filters}
        isDefaultFilters={isDefaultFilters}
        onChangeJunction={(junctionId) =>
          setFilters((prev) => ({ ...prev, junctionId }))
        }
        onChangeWindow={(windowId: ObservationWindowId) =>
          setFilters((prev) => ({ ...prev, windowId }))
        }
        onChangeInterval={(intervalMinutes: AggregationIntervalMinutes) =>
          setFilters((prev) => ({ ...prev, intervalMinutes }))
        }
        onReset={handleResetFilters}
      />

      {/* Row 2 — Four Functional KPI Cards */}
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
              Scope: {computed.selectedJunctionLabel} &middot;{" "}
              {computed.observationPeriodRangeIst}
            </p>
          </div>
        </div>

        <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <KpiCard
              label="Total Observed Vehicles"
              value={summary.totalObservedVehicles.toLocaleString("en-US")}
              unit="vehicles"
              context={`Sum of observed vehicles across ${computed.selectedJunctionLabel}.`}
              badgeText="Simulated"
              tone="brand"
              icon={
                <Car className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              }
              footer={
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>Observation window</span>
                  <span className="font-mono font-medium text-[#111827] tabular-nums">
                    {computed.observationPeriodRangeIst}
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem>
            <KpiCard
              label="Monitored Junctions"
              value={String(summary.monitoredJunctionsCount)}
              unit={summary.monitoredJunctionsCount === 1 ? "junction" : "junctions"}
              context="Active demo corridor nodes included in the current filter scope."
              badgeText="Active Scope"
              tone="neutral"
              icon={
                <MapPin className="h-4 w-4 text-[#111827]" aria-hidden="true" />
              }
              footer={
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>Selection</span>
                  <span className="truncate pl-2 font-medium text-[#111827]">
                    {computed.selectedJunctionLabel}
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem>
            <KpiCard
              label="High-Congestion Junctions"
              value={String(summary.highCongestionJunctionsCount)}
              unit={
                summary.highCongestionJunctionsCount === 1
                  ? "junction"
                  : "junctions"
              }
              context="Junctions classified as High or Severe in simulated observations."
              badgeText="Illustrative"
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
                    {summary.highCongestionJunctionsCount} High
                  </span>
                  <span className="text-[#94A3B8]">&middot;</span>
                  <span className="text-[#B45309]">
                    {summary.moderateCongestionJunctionsCount} Moderate
                  </span>
                  <span className="text-[#94A3B8]">&middot;</span>
                  <span className="text-[#15803D]">
                    {summary.lowCongestionJunctionsCount} Low
                  </span>
                </div>
              }
            />
          </StaggerItem>

          <StaggerItem>
            <KpiCard
              label="Next 30-Minute Forecast"
              value={
                summary.forecast30MinVehicles !== null
                  ? summary.forecast30MinVehicles.toLocaleString("en-US")
                  : "Pending"
              }
              unit={summary.forecast30MinVehicles !== null ? "vehicles" : ""}
              context="Illustrative 30-minute horizon; live forecast service connects later."
              badgeText={
                summary.forecastAvailability === "illustrative"
                  ? "Illustrative"
                  : "Unavailable"
              }
              tone="forecast"
              icon={
                <TrendingUp
                  className="h-4 w-4 text-[#7C3AED]"
                  aria-hidden="true"
                />
              }
              footer={
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>Forecast horizon</span>
                  <span className="font-medium text-[#6D28D9]">
                    30 min (Simulated basis)
                  </span>
                </div>
              }
            />
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* Row 3 — Primary Analytics (~65% Traffic Volume / ~35% Vehicle Distribution) */}
      <section aria-label="Primary traffic analytics" className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TrafficVolumeChart
            buckets={computed.trendBuckets}
            intervalMinutes={filters.intervalMinutes}
            selectedScopeLabel={computed.selectedJunctionLabel}
            totalReconciledVehicles={computed.totalReconciledTrendVehicles}
            onResetFilters={handleResetFilters}
          />
        </div>
        <div className="xl:col-span-4">
          <VehicleDistributionChart
            categories={computed.vehicleDistribution}
            totalVehicles={computed.totalReconciledCategoryVehicles}
            observationPeriodLabel={computed.observationPeriodRangeIst}
            onResetFilters={handleResetFilters}
          />
        </div>
      </section>

      {/* Row 4 — Supporting Analytics: Junction Overview + Observation Summary */}
      <section aria-label="Supporting analytics" className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <JunctionSummary
            rows={computed.junctionRows}
            sortOrder={filters.junctionSort}
            onToggleSort={() =>
              setFilters((prev) => ({
                ...prev,
                junctionSort: prev.junctionSort === "desc" ? "asc" : "desc",
              }))
            }
            onSelectJunction={(junctionId) =>
              setFilters((prev) => ({ ...prev, junctionId }))
            }
            selectedJunctionId={filters.junctionId}
            onResetFilters={handleResetFilters}
          />
        </div>

        {/* Observation Summary & Upcoming Module Roadmap */}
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
                  Cross-chart reconciliation and active scope metadata
                </p>
              </div>
              <Badge tone={isReconciled ? "low" : "moderate"}>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isReconciled ? "Reconciled" : "Mismatch"}</span>
              </Badge>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs">
              <div>
                <dt className="text-[#64748B]">Selected Scope</dt>
                <dd className="mt-0.5 font-semibold text-[#111827]">
                  {computed.selectedJunctionLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Time Window (IST)</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {computed.observationPeriodRangeIst}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Chart Bucket Total</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {computed.totalReconciledTrendVehicles.toLocaleString("en-US")}{" "}
                  vehicles
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">7-Class Category Sum</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#111827] tabular-nums">
                  {computed.totalReconciledCategoryVehicles.toLocaleString("en-US")}{" "}
                  vehicles
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="upcoming-modules-heading"
            className="flex-1 rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="upcoming-modules-heading"
                className="text-sm font-semibold text-[#111827]"
              >
                Upcoming Mobility Modules
              </h3>
              <span className="text-xs text-[#64748B]">Scheduled next</span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5">
              {upcomingModules.map((mod) => {
                const Icon = UPCOMING_ICONS[mod.icon];
                return (
                  <div
                    key={mod.id}
                    className="flex flex-col justify-between rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                        <Icon
                          className="h-3.5 w-3.5 shrink-0 text-[#C2410C]"
                          aria-hidden="true"
                        />
                        <span>{mod.title}</span>
                      </span>
                      <Clock
                        className="h-3 w-3 shrink-0 text-[#94A3B8]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                      {mod.keyDimensions}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
