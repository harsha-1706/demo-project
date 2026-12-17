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
import { KpiCard } from "@/components/dashboard/KpiCard";
import { StaggerGroup, StaggerItem } from "@/components/motion/MotionPrimitives";
import { JunctionMovementDiagram } from "@/components/turning/JunctionMovementDiagram";
import { JunctionTurningComparisonChart } from "@/components/turning/JunctionTurningComparisonChart";
import { TurningDistributionChart } from "@/components/turning/TurningDistributionChart";
import { TurningMovementTable } from "@/components/turning/TurningMovementTable";
import { OBSERVATION_WINDOWS } from "@/data/simulated-analytics";
import { computeTurningPatternsView } from "@/lib/analytics-transforms";
import type {
  DashboardAnalyticsDataset,
  ObservationWindowId,
  TurningPatternsFilterState,
} from "@/types/traffic";

interface TurningPatternsViewProps {
  dataset: DashboardAnalyticsDataset;
}

export function TurningPatternsView({ dataset }: TurningPatternsViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedJunction = searchParams.get("junction");
  const validInitialJunction =
    requestedJunction &&
    dataset.junctions.some((j) => j.id === requestedJunction)
      ? requestedJunction
      : "all";

  const [filters, setFilters] = useState<TurningPatternsFilterState>({
    junctionId: validInitialJunction,
    windowId: "full",
    sortBy: "total",
    sortOrder: "desc",
  });

  const isDefaultFilters =
    filters.junctionId === "all" &&
    filters.windowId === "full" &&
    filters.sortBy === "total" &&
    filters.sortOrder === "desc";

  const view = useMemo(
    () => computeTurningPatternsView(dataset, filters),
    [dataset, filters]
  );

  const syncJunctionUrl = (nextJunctionId: string) => {
    const nextUrl =
      nextJunctionId === "all"
        ? pathname
        : `${pathname}?junction=${encodeURIComponent(nextJunctionId)}`;
    router.replace(nextUrl, { scroll: false });
  };

  const handleResetFilters = () => {
    setFilters({
      junctionId: "all",
      windowId: "full",
      sortBy: "total",
      sortOrder: "desc",
    });
    if (searchParams.get("junction") !== null) {
      router.replace(pathname, { scroll: false });
    }
  };

  return (
    <div className="space-y-6">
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
                value={filters.junctionId}
                onChange={(e) => {
                  const nextJunctionId = e.target.value;
                  setFilters((prev) => ({
                    ...prev,
                    junctionId: nextJunctionId,
                  }));
                  syncJunctionUrl(nextJunctionId);
                }}
                className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
              >
                <option value="all">
                  All Demo Junctions ({dataset.junctions.length})
                </option>
                {dataset.junctions.map((j) => (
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
                value={filters.windowId}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    windowId: e.target.value as ObservationWindowId,
                  }))
                }
                className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
              >
                {OBSERVATION_WINDOWS.map((win) => (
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
      <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            label="Total Classified Movements"
            value={view.summary.totalClassifiedMovements.toLocaleString("en-US")}
            unit="movements"
            context={`Scope: ${view.selectedJunctionLabel} (${view.observationPeriodRangeIst}).`}
            badgeText="Classified"
            tone="neutral"
            icon={
              <GitFork className="h-4 w-4 text-[#111827]" aria-hidden="true" />
            }
            footer={
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span>Unclassified vehicles</span>
                <span className="font-mono font-medium text-[#111827] tabular-nums">
                  {view.summary.unclassifiedVehicles.toLocaleString("en-US")}
                </span>
              </div>
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Left Turns"
            value={view.summary.leftCount.toLocaleString("en-US")}
            unit={`${view.summary.leftShare.toFixed(1)}%`}
            context="Share of classified directional movements turning left."
            badgeText="Directional"
            tone="neutral"
            icon={
              <ArrowLeft
                className="h-4 w-4 text-[#0284C7]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Straight Movements"
            value={view.summary.straightCount.toLocaleString("en-US")}
            unit={`${view.summary.straightShare.toFixed(1)}%`}
            context="Share of classified movements proceeding straight through."
            badgeText="Primary Flow"
            tone="brand"
            icon={
              <ArrowUp className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Right Turns"
            value={view.summary.rightCount.toLocaleString("en-US")}
            unit={`${view.summary.rightShare.toFixed(1)}%`}
            context="Share of classified directional movements turning right."
            badgeText="Directional"
            tone="forecast"
            icon={
              <ArrowRight
                className="h-4 w-4 text-[#7C3AED]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Row 3 — Interactive SVG Movement Diagram & Turning Distribution Chart */}
      <section
        aria-label="Junction movement visualization and distribution"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        <div className="xl:col-span-8">
          <JunctionMovementDiagram
            directions={view.directions}
            totalClassifiedMovements={view.summary.totalClassifiedMovements}
            selectedScopeLabel={view.selectedJunctionLabel}
            onResetFilters={handleResetFilters}
          />
        </div>
        <div className="xl:col-span-4">
          <TurningDistributionChart
            directions={view.directions}
            totalClassifiedMovements={view.summary.totalClassifiedMovements}
            observationPeriodLabel={view.observationPeriodRangeIst}
            onResetFilters={handleResetFilters}
          />
        </div>
      </section>

      {/* Row 4 — Turning Direction by Junction & Category Cross-Classification Notice */}
      <JunctionTurningComparisonChart
        rows={view.byJunction}
        onResetFilters={handleResetFilters}
      />

      {/* Row 5 — Detailed Turning Movement Table */}
      <TurningMovementTable
        rows={view.byJunction}
        sortBy={filters.sortBy}
        sortOrder={filters.sortOrder}
        onToggleSort={(col) =>
          setFilters((prev) => ({
            ...prev,
            sortBy: col,
            sortOrder:
              prev.sortBy === col && prev.sortOrder === "desc" ? "asc" : "desc",
          }))
        }
        onResetFilters={handleResetFilters}
      />
    </div>
  );
}
