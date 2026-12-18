"use client";

import { useReducedMotion } from "framer-motion";
import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { getCongestionMeta } from "@/components/ui/CongestionBadge";
import type { JunctionOverviewRow } from "@/types/traffic";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface ComparisonTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: JunctionOverviewRow }>;
}

function ComparisonTooltip({ active, payload }: ComparisonTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  const congestionMeta = getCongestionMeta(row.congestionLevel);

  return (
    <div className="min-w-[220px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="text-xs font-semibold text-[#111827]">{row.name}</div>
      <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
        {row.code} &middot; {row.corridor}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2">
        <span className="text-xs text-[#64748B]">Observed Vehicles</span>
        <span className="font-mono text-sm font-bold text-[#C2410C] tabular-nums">
          {row.observedVehicles.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Share of Scope</span>
        <span className="font-mono font-medium text-[#111827] tabular-nums">
          {row.percentageOfTotal.toFixed(1)}%
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Congestion (Illustrative)</span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: congestionMeta.dotColor }}
          />
          {congestionMeta.label}
        </span>
      </div>
    </div>
  );
}

interface JunctionComparisonChartProps {
  rows: JunctionOverviewRow[];
  selectedJunctionId: string | null;
  observationPeriodLabel: string;
  onSelectJunction: (junctionId: string) => void;
  onResetFilters: () => void;
}

export function JunctionComparisonChart({
  rows,
  selectedJunctionId,
  observationPeriodLabel,
  onSelectJunction,
  onResetFilters,
}: JunctionComparisonChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  const highest =
    rows.length > 0
      ? rows.reduce((max, r) =>
          r.observedVehicles > max.observedVehicles ? r : max
        )
      : null;

  return (
    <section
      aria-labelledby="junction-comparison-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="junction-comparison-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Junction Volume Comparison
              </h3>
              <Badge tone="brand">{observationPeriodLabel}</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Click any junction bar to inspect its volume trends, fleet mix,
              and turning breakdown below.
            </p>
          </div>
        </div>

        <div className="mt-4">
          {rows.length === 0 ? (
            <AnalyticsEmptyState
              title="No junctions match your current filters"
              description="Clear search or congestion filters to compare observed junction volumes."
              onResetFilters={onResetFilters}
            />
          ) : !isClient ? (
            <AnalyticsLoadingState heightClass="h-[300px]" />
          ) : (
            <div className="h-[300px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={rows}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 6, bottom: 6 }}
                >
                  <CartesianGrid
                    stroke="#E5E7EB"
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: "#E5E7EB" }}
                    tickFormatter={(v: number) => v.toLocaleString("en-US")}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={175}
                    tick={{ fill: "#111827", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, outline: "none" }}
                    content={<ComparisonTooltip />}
                    cursor={{ fill: "#FFF0E5", fillOpacity: 0.45 }}
                  />
                  <Bar
                    dataKey="observedVehicles"
                    name="Observed Vehicles"
                    radius={[0, 6, 6, 0]}
                    barSize={24}
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={500}
                    onClick={(data) => {
                      const payload = data as unknown as JunctionOverviewRow;
                      if (payload?.junctionId) {
                        onSelectJunction(payload.junctionId);
                      }
                    }}
                  >
                    {rows.map((entry) => {
                      const isSelected = selectedJunctionId === entry.junctionId;
                      return (
                        <Cell
                          key={entry.junctionId}
                          cursor="pointer"
                          fill={isSelected ? "#C2410C" : "#FF6B00"}
                          fillOpacity={
                            selectedJunctionId && !isSelected ? 0.45 : 1
                          }
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {highest ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          <span>
            Highest volume:{" "}
            <strong className="font-semibold text-[#111827]">
              {highest.name}
            </strong>{" "}
            (
            <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
              {highest.observedVehicles.toLocaleString("en-US")} vehicles
            </span>
            )
          </span>
          <span>Volume alone does not determine congestion severity.</span>
        </div>
      ) : null}
    </section>
  );
}
