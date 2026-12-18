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
  HistoricalAggregationInterval,
  HistoricalTrendPoint,
} from "@/types/traffic";

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: HistoricalTrendPoint }>;
}

function HistoricalTrendTooltip({ active, payload }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;

  return (
    <div className="min-w-[210px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="text-xs font-semibold text-[#111827]">
        {pt.fullLabelIst}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2">
        <span className="text-xs text-[#64748B]">Observed Vehicles</span>
        <span className="font-mono text-sm font-bold text-[#C2410C] tabular-nums">
          {pt.totalVehicles.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Avg Congestion Index</span>
        <span className="font-mono font-medium text-[#111827] tabular-nums">
          {pt.averageCongestionIndex !== null
            ? pt.averageCongestionIndex.toFixed(2)
            : "Unavailable"}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Stored Intervals</span>
        <span className="font-mono font-medium text-[#111827] tabular-nums">
          {pt.observationCount}
        </span>
      </div>
    </div>
  );
}

interface HistoricalTrendChartProps {
  points: HistoricalTrendPoint[];
  intervalMinutes: HistoricalAggregationInterval;
  scopeLabel: string;
  categoryLabel: string;
  totalObservedVehicles: number;
  onResetFilters: () => void;
}

export function HistoricalTrendChart({
  points,
  intervalMinutes,
  scopeLabel,
  categoryLabel,
  totalObservedVehicles,
  onResetFilters,
}: HistoricalTrendChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  const intervalLabel =
    intervalMinutes === 1440 ? "1-day buckets" : `${intervalMinutes}-min buckets`;

  return (
    <section
      aria-labelledby="historical-trend-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="historical-trend-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Historical Traffic Trend
              </h3>
              <Badge tone="brand">{intervalLabel}</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              {scopeLabel} &middot; {categoryLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111827]">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#FF6B00]"
            />
            Observed Vehicles
          </span>
        </div>

        <div className="mt-4">
          {points.length === 0 ? (
            <AnalyticsEmptyState
              title="No observations in selected historical range"
              description="No stored simulated intervals exist for the selected dates. Available archive spans 2026-12-04 to 2026-12-17 IST."
              onResetFilters={onResetFilters}
            />
          ) : !isClient ? (
            <AnalyticsLoadingState heightClass="h-[310px]" />
          ) : (
            <div className="h-[310px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={points}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient
                      id="tpHistOrangeFill"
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
                    padding={{ left: 10, right: 10 }}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={6}
                    width={62}
                    tickFormatter={(v: number) => v.toLocaleString("en-US")}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, outline: "none" }}
                    content={<HistoricalTrendTooltip />}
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
                    fill="url(#tpHistOrangeFill)"
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={450}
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

      {points.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          <span>
            Showing {points.length}{" "}
            {points.length === 1 ? "bucket" : "non-empty buckets"} (missing
            intervals are not interpolated)
          </span>
          <span className="font-mono tabular-nums">
            Reconciled total:{" "}
            <strong className="text-[#111827]">
              {totalObservedVehicles.toLocaleString("en-US")} vehicles
            </strong>
          </span>
        </div>
      ) : null}
    </section>
  );
}
