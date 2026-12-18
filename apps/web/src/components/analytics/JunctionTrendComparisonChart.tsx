"use client";

import { useReducedMotion } from "framer-motion";
import { useSyncExternalStore } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
  JunctionComparisonSeriesPoint,
  JunctionMetadata,
} from "@/types/traffic";

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const SERIES_COLORS = [
  "#FF6B00",
  "#171717",
  "#0284C7",
  "#7C3AED",
  "#16A34A",
  "#D97706",
];

interface JunctionTrendComparisonChartProps {
  junctions: readonly JunctionMetadata[];
  columns: JunctionComparisonSeriesPoint[];
  activeJunctionIds: string[];
  isSingleJunctionScope: boolean;
  onToggleComparisonJunction: (junctionId: string) => void;
  onResetFilters: () => void;
}

export function JunctionTrendComparisonChart({
  junctions,
  columns,
  activeJunctionIds,
  isSingleJunctionScope,
  onToggleComparisonJunction,
  onResetFilters,
}: JunctionTrendComparisonChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  const chartData = columns.map((col) => ({
    labelIst: col.labelIst,
    fullLabelIst: col.fullLabelIst,
    ...col.valuesByJunction,
  }));

  const selectedJunctionObjects = junctions.filter((j) =>
    activeJunctionIds.includes(j.id)
  );

  return (
    <section
      aria-labelledby="junction-trend-comparison-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="junction-trend-comparison-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Junction Trend Comparison
              </h3>
              <Badge tone="neutral">
                {selectedJunctionObjects.length} series
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Compare aligned time-bucketed traffic trajectories across
              selected junctions
            </p>
          </div>
        </div>

        {/* Selectable Junction Series Toggles (when viewing All Junctions) */}
        {!isSingleJunctionScope ? (
          <div
            role="group"
            aria-label="Toggle junction series"
            className="mt-3 flex flex-wrap gap-1.5"
          >
            {junctions.map((j, idx) => {
              const isActive = activeJunctionIds.includes(j.id);
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              return (
                <button
                  key={j.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onToggleComparisonJunction(j.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                    isActive
                      ? "border-[#171717] bg-[#F8FAFC] text-[#111827]"
                      : "border-[#E5E7EB] bg-white text-[#94A3B8] hover:text-[#475569]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: color,
                      opacity: isActive ? 1 : 0.35,
                    }}
                  />
                  <span>{j.code}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mt-4">
          {chartData.length === 0 || selectedJunctionObjects.length === 0 ? (
            <AnalyticsEmptyState
              title="No junction comparison series selected"
              description="Select at least one junction series and a valid date range within 2026-12-04 to 2026-12-17 IST."
              onResetFilters={onResetFilters}
            />
          ) : !isClient ? (
            <AnalyticsLoadingState heightClass="h-[290px]" />
          ) : (
            <div className="h-[290px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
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
                    minTickGap={22}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    tickFormatter={(v: number) => v.toLocaleString("en-US")}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, outline: "none" }}
                    formatter={(val) =>
                      val === null || val === undefined
                        ? "Missing"
                        : Number(val).toLocaleString("en-US")
                    }
                    labelFormatter={(_, payload) =>
                      (payload?.[0]?.payload as { fullLabelIst?: string })
                        ?.fullLabelIst ?? ""
                    }
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderRadius: "10px",
                      borderColor: "#E5E7EB",
                      color: "#111827",
                      fontSize: "12px",
                      opacity: 1,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  {selectedJunctionObjects.map((j) => {
                    const colorIdx = junctions.findIndex((x) => x.id === j.id);
                    const color =
                      SERIES_COLORS[(colorIdx >= 0 ? colorIdx : 0) % SERIES_COLORS.length];
                    return (
                      <Line
                        key={j.id}
                        type="monotone"
                        dataKey={j.id}
                        name={j.name}
                        stroke={color}
                        strokeWidth={2}
                        dot={false}
                        connectNulls={false}
                        isAnimationActive={!shouldReduceMotion}
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <p className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] text-[#64748B]">
        Toggle junction codes above to avoid overcrowding. Gaps indicate missing
        intervals without artificial interpolation.
      </p>
    </section>
  );
}
