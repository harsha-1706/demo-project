"use client";

import { GitFork, Gauge, MapPin } from "lucide-react";
import { TrafficVolumeChart } from "@/components/dashboard/TrafficVolumeChart";
import { VehicleDistributionChart } from "@/components/dashboard/VehicleDistributionChart";
import { RevealSection } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import { PulseButton } from "@/components/ui/PulseButton";
import type {
  AggregationIntervalMinutes,
  JunctionDetailView,
} from "@/types/traffic";

interface JunctionDetailPanelProps {
  detail: JunctionDetailView;
  intervalMinutes: AggregationIntervalMinutes;
  onResetFilters: () => void;
  mode?: "summary" | "charts" | "full";
}

export function JunctionDetailPanel({
  detail,
  intervalMinutes,
  onResetFilters,
  mode = "full",
}: JunctionDetailPanelProps) {
  const { junction, trendBuckets, vehicleDistribution, turningSummary } =
    detail;
  const showSummary = mode === "full" || mode === "summary";
  const showCharts = mode === "full" || mode === "charts";

  return (
    <RevealSection key={`${junction.junctionId}-${mode}`}>
      <section
        id={showSummary ? "selected-junction-detail" : undefined}
        aria-labelledby={showSummary ? "junction-detail-heading" : undefined}
        className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
      >
        {showSummary ? (
          <>
            {/* Selected Junction Header */}
        <div
          className={`flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 ${
            mode === "summary" ? "" : "lg:flex-row lg:items-center lg:justify-between"
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#FED7AA] bg-[#FFF0E5]">
              <MapPin className="h-5 w-5 text-[#C2410C]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="junction-detail-heading"
                  className="text-lg font-bold tracking-tight text-[#111827]"
                >
                  {junction.name}
                </h3>
                <Badge tone="neutral" className="font-mono">
                  {junction.code}
                </Badge>
                <CongestionBadge level={junction.congestionLevel} />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                {junction.corridor} &middot; Observation window:{" "}
                <span className="font-mono text-[#111827]">
                  {junction.observationPeriodLabel}
                </span>
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <PulseButton
              href={`/turning-patterns?junction=${encodeURIComponent(
                junction.junctionId
              )}`}
              variant="primary"
              className="w-full sm:w-auto"
            >
              View Turning Patterns
            </PulseButton>
          </div>
        </div>

        {/* Summary Metrics & Turning Snapshot Strip */}
        <div
          className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
            mode === "summary" ? "" : "lg:grid-cols-4"
          }`}
        >
          <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
            <div className="text-xs font-medium text-[#64748B]">
              Total Observed Vehicles
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-[#111827] tabular-nums">
              {junction.observedVehicles.toLocaleString("en-US")}
            </div>
            <div className="mt-0.5 text-xs text-[#64748B]">
              {junction.percentageOfTotal.toFixed(1)}% of filtered scope
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
              <Gauge className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
              <span>Congestion &amp; Speed</span>
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-[#111827] tabular-nums">
              {junction.averageCongestionIndex !== null
                ? junction.averageCongestionIndex.toFixed(2)
                : "Unavailable"}
            </div>
            <div className="mt-0.5 text-xs text-[#64748B]">
              {junction.averageSpeedKmh !== null
                ? `Avg speed ${junction.averageSpeedKmh.toFixed(1)} km/h (simulated)`
                : "Speed data unavailable"}
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#64748B]">
              <span className="flex items-center gap-1.5">
                <GitFork
                  className="h-3.5 w-3.5 text-[#C2410C]"
                  aria-hidden="true"
                />
                <span>Turning Movement Summary</span>
              </span>
              <span className="font-mono text-[#111827] tabular-nums">
                {turningSummary.totalClassified.toLocaleString("en-US")} classified
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5">
                <div className="text-[#64748B]">Left</div>
                <div className="font-mono font-bold text-[#0284C7] tabular-nums">
                  {turningSummary.left.toLocaleString("en-US")} (
                  {turningSummary.leftShare.toFixed(1)}%)
                </div>
              </div>
              <div className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5">
                <div className="text-[#64748B]">Straight</div>
                <div className="font-mono font-bold text-[#C2410C] tabular-nums">
                  {turningSummary.straight.toLocaleString("en-US")} (
                  {turningSummary.straightShare.toFixed(1)}%)
                </div>
              </div>
              <div className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5">
                <div className="text-[#64748B]">Right</div>
                <div className="font-mono font-bold text-[#7C3AED] tabular-nums">
                  {turningSummary.right.toLocaleString("en-US")} (
                  {turningSummary.rightShare.toFixed(1)}%)
                </div>
              </div>
            </div>
          </div>
          </div>
          </>
        ) : null}

        {/* Reused FE-02 Trend & Vehicle Distribution Charts Scoped to Selected Junction */}
        {showCharts ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8">
              <TrafficVolumeChart
                buckets={trendBuckets}
                intervalMinutes={intervalMinutes}
                selectedScopeLabel={junction.name}
                totalReconciledVehicles={junction.observedVehicles}
                onResetFilters={onResetFilters}
              />
            </div>
            <div className="xl:col-span-4">
              <VehicleDistributionChart
                categories={vehicleDistribution}
                totalVehicles={junction.observedVehicles}
                observationPeriodLabel={junction.observationPeriodLabel}
                onResetFilters={onResetFilters}
              />
            </div>
          </div>
        ) : null}
      </section>
    </RevealSection>
  );
}
