"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  GitFork,
  RotateCcw,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import {
  RevealSection,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { JunctionMovementDiagram } from "@/components/turning/JunctionMovementDiagram";
import { JunctionTurningComparisonChart } from "@/components/turning/JunctionTurningComparisonChart";
import { TurningDistributionChart } from "@/components/turning/TurningDistributionChart";
import { TurningMovementTable } from "@/components/turning/TurningMovementTable";
import {
  fetchAnalyticsOverview,
  fetchJunctionAnalytics,
  fetchJunctions,
  fetchTurningMovements,
} from "@/lib/api-client";
import {
  buildLiveTimeWindowOptions,
  formatIstRange,
  mapTurningAnalyticsToRows,
  mapTurningBreakdownToDirections,
  type LiveTimeWindowId,
} from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type { JunctionDto, TurningMovementsAnalyticsDto } from "@/types/api";
import type { TurningPatternsFilterState } from "@/types/traffic";

interface LoadedTurningState {
  junctions: JunctionDto[];
  turning: TurningMovementsAnalyticsDto;
  totalObservedVehicles: number;
  datasetBounds: { start: string | null; end: string | null };
}

export function TurningPatternsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedJunction = searchParams.get("junction");

  const [junctionId, setJunctionId] = useState<string>(requestedJunction ?? "all");
  const [windowId, setWindowId] = useState<LiveTimeWindowId>("all");
  const [sortBy, setSortBy] =
    useState<TurningPatternsFilterState["sortBy"]>("total");
  const [sortOrder, setSortOrder] =
    useState<TurningPatternsFilterState["sortOrder"]>("desc");

  const requestKey = `${junctionId}|${windowId}`;
  const { data: state, error, isLoading, reload } =
    useApiResource<LoadedTurningState>(requestKey, async (signal) => {
      const [junctionsRes, fullOverviewRes] = await Promise.all([
        fetchJunctions(signal),
        fetchAnalyticsOverview(undefined, signal),
      ]);
      const junctions = junctionsRes.data;
      const fullBounds = fullOverviewRes.data.datasetRange;
      const activeJunctionId =
        junctionId !== "all" && junctions.some((j) => j.id === junctionId)
          ? junctionId
          : undefined;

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

      const [turningRes, vehicleScopeTotal] = await Promise.all([
        fetchTurningMovements(
          { ...timeParams, junctionId: activeJunctionId },
          signal
        ),
        activeJunctionId
          ? fetchJunctionAnalytics(activeJunctionId, timeParams, signal).then(
              (r) => r.data.totalVehicles
            )
          : windowId === "all"
            ? Promise.resolve(fullOverviewRes.data.totalVehicles)
            : fetchAnalyticsOverview(timeParams, signal).then(
                (r) => r.data.totalVehicles
              ),
      ]);

      return {
        junctions,
        turning: turningRes.data,
        totalObservedVehicles: vehicleScopeTotal,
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
    junctionId === "all" &&
    windowId === "all" &&
    sortBy === "total" &&
    sortOrder === "desc";

  const syncJunctionUrl = (nextJunctionId: string) => {
    const nextUrl =
      nextJunctionId === "all"
        ? pathname
        : `${pathname}?junction=${encodeURIComponent(nextJunctionId)}`;
    router.replace(nextUrl, { scroll: false });
  };

  const handleResetFilters = () => {
    setJunctionId("all");
    setWindowId("all");
    setSortBy("total");
    setSortOrder("desc");
    if (searchParams.get("junction") !== null) {
      router.replace(pathname, { scroll: false });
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
        title="No turning movement analytics returned"
        description="The backend returned no turning movement data."
      />
    );
  }

  const { junctions, turning, totalObservedVehicles } = state;
  const effectiveJunctionId =
    junctionId !== "all" && junctions.some((j) => j.id === junctionId)
      ? junctionId
      : "all";
  const selectedJunctionObj =
    effectiveJunctionId !== "all"
      ? junctions.find((j) => j.id === effectiveJunctionId) ?? null
      : null;
  const selectedJunctionLabel = selectedJunctionObj
    ? `${selectedJunctionObj.name} (${selectedJunctionObj.code})`
    : `All Demo Junctions (${junctions.length})`;

  const observationPeriodRangeIst = formatIstRange(
    turning.observationPeriod.start ?? state.datasetBounds.start,
    turning.observationPeriod.end ?? state.datasetBounds.end
  );

  const directions = mapTurningBreakdownToDirections(turning.totals);
  const junctionsMap = new Map(junctions.map((j) => [j.id, j]));
  const byJunction = mapTurningAnalyticsToRows(turning, junctionsMap).sort(
    (a, b) => {
      const valA =
        sortBy === "left"
          ? a.left
          : sortBy === "straight"
            ? a.straight
            : sortBy === "right"
              ? a.right
              : a.totalClassified;
      const valB =
        sortBy === "left"
          ? b.left
          : sortBy === "straight"
            ? b.straight
            : sortBy === "right"
              ? b.right
              : b.totalClassified;
      return sortOrder === "desc" ? valB - valA : valA - valB;
    }
  );

  const totalClassifiedMovements = turning.totals.totalMovements;
  const unclassifiedVehicles = Math.max(
    0,
    totalObservedVehicles - totalClassifiedMovements
  );

  return (
    <div className="space-y-6">
      {error ? (
        <AnalyticsErrorState
          title="Unable to refresh turning patterns"
          code={error.code}
          message={error.message}
          onRetry={reload}
        />
      ) : null}

      {/* Row 1 — Observation Filters */}
      <section
        aria-label="Turning pattern filters"
        className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tp-junction-select"
                className="text-xs font-semibold text-[#111827]"
              >
                Junction Scope
              </label>
              <select
                id="tp-junction-select"
                name="junctionId"
                value={effectiveJunctionId}
                onChange={(e) => {
                  const nextJunctionId = e.target.value;
                  setJunctionId(nextJunctionId);
                  syncJunctionUrl(nextJunctionId);
                }}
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
                htmlFor="tp-window-select"
                className="text-xs font-semibold text-[#111827]"
              >
                Observation Period
              </label>
              <select
                id="tp-window-select"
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

      {/* Row 2 — Turning Movement KPI Cards */}
      <StaggerGroup className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 01"
            label="Classified Movements"
            value={totalClassifiedMovements.toLocaleString("en-US")}
            unit="movements"
            context={`${selectedJunctionLabel} · ${observationPeriodRangeIst}`}
            tone="neutral"
            icon={
              <GitFork className="h-3.5 w-3.5 text-[#111827]" aria-hidden="true" />
            }
            footer={
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span>Unclassified vehicles</span>
                <span className="font-mono font-semibold text-[#111827] tabular-nums">
                  {unclassifiedVehicles.toLocaleString("en-US")}
                </span>
              </div>
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 02"
            label="Left Turns"
            value={turning.totals.left.count.toLocaleString("en-US")}
            unit={`${turning.totals.left.percentageShare.toFixed(1)}%`}
            context="Share turning left across active scope"
            tone="neutral"
            icon={
              <ArrowLeft
                className="h-3.5 w-3.5 text-[#0284C7]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 03"
            label="Straight Movements"
            value={turning.totals.straight.count.toLocaleString("en-US")}
            unit={`${turning.totals.straight.percentageShare.toFixed(1)}%`}
            context="Primary straight-through corridor share"
            tone="brand"
            icon={
              <ArrowUp className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 04"
            label="Right Turns"
            value={turning.totals.right.count.toLocaleString("en-US")}
            unit={`${turning.totals.right.percentageShare.toFixed(1)}%`}
            context="Share turning right across active scope"
            tone="forecast"
            icon={
              <ArrowRight
                className="h-3.5 w-3.5 text-[#7C3AED]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Row 3 — Interactive SVG Movement Diagram & Proportional Movement Bars */}
      <RevealSection>
        <section
          aria-label="Junction movement visualization and distribution"
          className="grid grid-cols-1 gap-4 xl:grid-cols-12"
        >
          <div className="xl:col-span-8">
            <JunctionMovementDiagram
              directions={directions}
              totalClassifiedMovements={totalClassifiedMovements}
              selectedScopeLabel={selectedJunctionLabel}
              onResetFilters={handleResetFilters}
            />
          </div>
          <div className="xl:col-span-4">
            <TurningDistributionChart
              directions={directions}
              totalClassifiedMovements={totalClassifiedMovements}
              observationPeriodLabel={observationPeriodRangeIst}
              onResetFilters={handleResetFilters}
            />
          </div>
        </section>
      </RevealSection>

      {/* Row 4 — Turning Direction by Junction Comparison */}
      <ScrollReveal>
        <JunctionTurningComparisonChart
          rows={byJunction}
          onResetFilters={handleResetFilters}
        />
      </ScrollReveal>

      {/* Row 5 — Detailed Turning Movement Table */}
      <ScrollReveal delay={0.06}>
        <TurningMovementTable
          rows={byJunction}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onToggleSort={(col) => {
            setSortOrder(sortBy === col && sortOrder === "desc" ? "asc" : "desc");
            setSortBy(col);
          }}
          onResetFilters={handleResetFilters}
        />
      </ScrollReveal>
    </div>
  );
}
