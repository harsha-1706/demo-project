"use client";

import { useReducedMotion } from "framer-motion";
import { useSyncExternalStore } from "react";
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
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type {
  AggregationIntervalMinutes,
  TrafficTrendBucket,
} from "@/types/traffic";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface VolumeTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TrafficTrendBucket }>;
}

function VolumeTooltip({ active, payload }: VolumeTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0].payload;

  return (
    <div className="min-w-[200px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="text-xs font-semibold text-[#111827]">
        {bucket.rangeLabelIst}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2">
        <span className="text-xs text-[#64748B]">Observed Volume</span>
        <span className="font-mono text-sm font-bold text-[#C2410C] tabular-nums">
          {bucket.totalVehicles.toLocaleString("en-US")} vehicles
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Avg Congestion Index</span>
        <span className="font-mono font-medium text-[#111827] tabular-nums">
          {bucket.averageCongestionIndex !== null
            ? bucket.averageCongestionIndex.toFixed(2)
            : "Unavailable"}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Observations</span>
        <span className="font-mono font-medium text-[#111827] tabular-nums">
          {bucket.observationCount} ({bucket.junctionCount}{" "}
          {bucket.junctionCount === 1 ? "junction" : "junctions"})
        </span>
      </div>
    </div>
  );
}

interface TrafficVolumeChartProps {
  buckets: TrafficTrendBucket[];
  intervalMinutes: AggregationIntervalMinutes;
  selectedScopeLabel: string;
  totalReconciledVehicles: number;
  onResetFilters: () => void;
}

export function TrafficVolumeChart({
  buckets,
  intervalMinutes,
  selectedScopeLabel,
  totalReconciledVehicles,
  onResetFilters,
}: TrafficVolumeChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  const peakBucket =
    buckets.length > 0
      ? buckets.reduce((max, b) =>
          b.totalVehicles > max.totalVehicles ? b : max
        )
      : null;

  return (
    <section
      aria-labelledby="traffic-volume-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="traffic-volume-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Traffic Volume Trends
              </h3>
              <Badge tone="brand">{intervalMinutes}-min intervals</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Observed simulated vehicle volume for {selectedScopeLabel}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111827]">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full bg-[#FF6B00]"
              />
              Observed Vehicles
            </span>
          </div>
        </div>

        <div className="mt-4">
          {buckets.length === 0 ? (
            <AnalyticsEmptyState
              title="No traffic volume observations in selected scope"
              description="Adjust the junction or observation period filters to view time-bucketed vehicle counts."
              onResetFilters={onResetFilters}
            />
          ) : !isClient ? (
            <AnalyticsLoadingState heightClass="h-[300px]" />
          ) : (
            <div className="h-[300px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={buckets}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient
                      id="tpVolumeOrangeFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#FF6B00" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#FF6B00" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="#E5E7EB"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="labelIst"
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: "#E5E7EB" }}
                    tickMargin={8}
                    padding={{ left: 12, right: 10 }}
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={6}
                    width={58}
                    tickFormatter={(val: number) => val.toLocaleString("en-US")}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, outline: "none" }}
                    content={<VolumeTooltip />}
                    cursor={{
                      stroke: "#CBD5E1",
                      strokeWidth: 1,
                      strokeDasharray: "4 4",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalVehicles"
                    name="Observed Vehicles"
                    stroke="#FF6B00"
                    strokeWidth={2.5}
                    fill="url(#tpVolumeOrangeFill)"
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={500}
                    activeDot={{
                      r: 5,
                      fill: "#C2410C",
                      stroke: "#FFFFFF",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Accessible Numerical Summary */}
      {buckets.length > 0 && peakBucket ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          <span>
            Peak bucket:{" "}
            <strong className="font-semibold text-[#111827]">
              {peakBucket.rangeLabelIst}
            </strong>{" "}
            (
            <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
              {peakBucket.totalVehicles.toLocaleString("en-US")} vehicles
            </span>
            )
          </span>
          <span className="font-mono tabular-nums">
            Total across {buckets.length} buckets:{" "}
            <strong className="text-[#111827]">
              {totalReconciledVehicles.toLocaleString("en-US")}
            </strong>
          </span>
        </div>
      ) : null}
    </section>
  );
}
