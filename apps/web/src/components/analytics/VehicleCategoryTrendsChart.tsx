"use client";

import { useReducedMotion } from "framer-motion";
import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
import {
  DEFAULT_HISTORICAL_CATEGORIES,
  type HistoricalCategoryOption,
} from "@/lib/historical-api-transforms";
import type {
  HistoricalTrendPoint,
  VehicleCategoryCode,
} from "@/types/traffic";

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface VehicleCategoryTrendsChartProps {
  points: HistoricalTrendPoint[];
  selectedCategory: "all" | VehicleCategoryCode;
  categories?: readonly HistoricalCategoryOption[];
  totalObservedVehicles: number;
  onResetFilters: () => void;
}

export function VehicleCategoryTrendsChart({
  points,
  selectedCategory,
  categories = DEFAULT_HISTORICAL_CATEGORIES,
  totalObservedVehicles,
  onResetFilters,
}: VehicleCategoryTrendsChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  const chartData = points.map((p) => ({
    labelIst: p.labelIst,
    fullLabelIst: p.fullLabelIst,
    ...p.vehicleCategoryTotals,
  }));

  const activeCategories =
    selectedCategory === "all"
      ? categories
      : categories.filter((c) => c.code === selectedCategory);

  return (
    <section
      aria-labelledby="category-trends-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="category-trends-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Vehicle Category Trends
              </h3>
              <Badge tone="neutral">Vehicle Counts</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Composition across the 7 canonical classes (raw vehicle counts,
              distinct from PCU weights)
            </p>
          </div>
        </div>

        <div className="mt-4">
          {chartData.length === 0 ? (
            <AnalyticsEmptyState
              title="No category trend observations"
              description="No simulated observations matched the active date range or junction scope."
              onResetFilters={onResetFilters}
            />
          ) : !isClient ? (
            <AnalyticsLoadingState heightClass="h-[290px]" />
          ) : (
            <div className="h-[290px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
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
                    minTickGap={20}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={60}
                    tickFormatter={(v: number) => v.toLocaleString("en-US")}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, outline: "none" }}
                    formatter={(val) => Number(val ?? 0).toLocaleString("en-US")}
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
                  {activeCategories.map((cat, idx) => (
                    <Bar
                      key={cat.code}
                      dataKey={cat.code}
                      name={cat.shortName}
                      stackId="fleet"
                      fill={cat.color}
                      radius={
                        idx === activeCategories.length - 1
                          ? [4, 4, 0, 0]
                          : [0, 0, 0, 0]
                      }
                      isAnimationActive={!shouldReduceMotion}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {chartData.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          <span>Stacked counts reflect unweighted observed vehicles</span>
          <span className="font-mono tabular-nums">
            Sum:{" "}
            <strong className="text-[#111827]">
              {totalObservedVehicles.toLocaleString("en-US")} vehicles
            </strong>
          </span>
        </div>
      ) : null}
    </section>
  );
}
