"use client";

import { useReducedMotion } from "framer-motion";
import { Info } from "lucide-react";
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
import type { JunctionTurningRow } from "@/types/traffic";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface JunctionTurningChartProps {
  rows: JunctionTurningRow[];
  onResetFilters: () => void;
}

export function JunctionTurningComparisonChart({
  rows,
  onResetFilters,
}: JunctionTurningChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      aria-label="Junction turning comparison and category availability"
      className="grid grid-cols-1 gap-4 xl:grid-cols-12"
    >
      {/* Supported Junction-by-Direction Grouped/Stacked Chart */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-8">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                  Turning Movements by Junction
                </h3>
                <Badge tone="brand">Supported Contract</Badge>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                Directional movement comparison across monitored demo junctions
              </p>
            </div>
          </div>

          <div className="mt-4">
            {rows.length === 0 ? (
              <AnalyticsEmptyState
                title="No junction turning records available"
                description="Reset filters to compare turning directions across junctions."
                onResetFilters={onResetFilters}
              />
            ) : !isClient ? (
              <AnalyticsLoadingState heightClass="h-[280px]" />
            ) : (
              <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={rows}
                    margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid
                      stroke="#E5E7EB"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="code"
                      tick={{ fill: "#111827", fontSize: 12 }}
                      tickLine={false}
                      axisLine={{ stroke: "#E5E7EB" }}
                    />
                    <YAxis
                      tick={{ fill: "#64748B", fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                      width={52}
                      tickFormatter={(v: number) => v.toLocaleString("en-US")}
                    />
                    <Tooltip
                      wrapperStyle={{ zIndex: 50, outline: "none" }}
                      formatter={(value) =>
                        Number(value ?? 0).toLocaleString("en-US")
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
                    <Bar
                      dataKey="left"
                      name="Left Turns"
                      stackId="turning"
                      fill="#0284C7"
                      isAnimationActive={!shouldReduceMotion}
                    />
                    <Bar
                      dataKey="straight"
                      name="Straight Movements"
                      stackId="turning"
                      fill="#FF6B00"
                      isAnimationActive={!shouldReduceMotion}
                    />
                    <Bar
                      dataKey="right"
                      name="Right Turns"
                      stackId="turning"
                      fill="#7C3AED"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={!shouldReduceMotion}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Honest Vehicle Category vs Turning Direction Status Card (Section 18) */}
      <aside
        aria-labelledby="category-turning-status-heading"
        className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-4"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#FED7AA] bg-[#FFF0E5]">
                <Info className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="category-turning-status-heading"
                  className="text-sm font-semibold text-[#111827]"
                >
                  Vehicle Category vs. Turning Direction
                </h3>
                <span className="text-xs text-[#64748B]">
                  Cross-classification status
                </span>
              </div>
            </div>
            <Badge tone="neutral">Unavailable</Badge>
          </div>

          <div className="mt-4 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <div className="text-xs font-semibold text-[#111827]">
              Not supported by current observation schema
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              In the current TrafficPulse data contract,{" "}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#111827]">
                turning_movements
              </code>{" "}
              records store aggregate{" "}
              <strong className="font-medium text-[#111827]">
                left, straight, and right
              </strong>{" "}
              counts per observation interval without a{" "}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#111827]">
                vehicle_category_id
              </code>{" "}
              dimension.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              To preserve analytical integrity, TrafficPulse does not estimate or
              fabricate joint vehicle-by-direction relationships from unrelated
              totals.
            </p>
          </div>
        </div>

        <div className="mt-4 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          7-class vehicle totals remain available on Overview and Junction
          Detail views.
        </div>
      </aside>
    </section>
  );
}
