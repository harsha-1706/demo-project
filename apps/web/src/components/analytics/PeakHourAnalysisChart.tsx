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
import type { PeakHourSlot } from "@/types/traffic";

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface PeakHourTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: PeakHourSlot }>;
}

function PeakHourTooltip({ active, payload }: PeakHourTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const slot = payload[0].payload;

  return (
    <div className="min-w-[190px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="text-xs font-semibold text-[#111827]">
        {slot.hourLabel} IST Window
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2 text-xs">
        <span className="text-[#64748B]">Avg / Observed Day</span>
        <span className="font-mono font-bold text-[#C2410C] tabular-nums">
          {slot.averageVehiclesPerDay.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Total ({slot.observedDaysCount}d)</span>
        <span className="font-mono font-medium text-[#111827] tabular-nums">
          {slot.totalVehicles.toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
}

interface PeakHourAnalysisChartProps {
  hours: PeakHourSlot[];
  isSingleDayView: boolean;
  scopeLabel: string;
  onResetFilters: () => void;
}

export function PeakHourAnalysisChart({
  hours,
  isSingleDayView,
  scopeLabel,
  onResetFilters,
}: PeakHourAnalysisChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();

  const metricKey = isSingleDayView ? "totalVehicles" : "averageVehiclesPerDay";
  const peakSlot =
    hours.length > 0
      ? hours.reduce((max, h) => (h[metricKey] > max[metricKey] ? h : max))
      : null;

  return (
    <section
      aria-labelledby="peak-hour-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="peak-hour-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Peak-Hour Analysis
              </h3>
              <Badge tone="brand">
                {isSingleDayView ? "Single-Day Totals" : "Daily Average / Hour"}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Hourly traffic profile in IST for {scopeLabel}
            </p>
          </div>
        </div>

        <div className="mt-4">
          {hours.length === 0 ? (
            <AnalyticsEmptyState
              title="No hourly observations available"
              description="No simulated observations matched the active date range or junction scope."
              onResetFilters={onResetFilters}
            />
          ) : !isClient ? (
            <AnalyticsLoadingState heightClass="h-[290px]" />
          ) : (
            <div className="h-[290px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={hours}
                  margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="#E5E7EB"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="hourLabel"
                    tick={{ fill: "#64748B", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#E5E7EB" }}
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tickFormatter={(v: number) => v.toLocaleString("en-US")}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, outline: "none" }}
                    content={<PeakHourTooltip />}
                  />
                  <Bar
                    dataKey={metricKey}
                    name={
                      isSingleDayView ? "Total Vehicles" : "Avg Vehicles / Day"
                    }
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!shouldReduceMotion}
                  >
                    {hours.map((entry) => {
                      const isPeak = peakSlot?.hourIst === entry.hourIst;
                      return (
                        <Cell
                          key={entry.hourIst}
                          fill={isPeak ? "#C2410C" : "#FF6B00"}
                          fillOpacity={isPeak ? 1 : 0.72}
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

      {peakSlot ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          <span>
            Peak observed hour:{" "}
            <strong className="text-[#111827]">{peakSlot.hourLabel} IST</strong>{" "}
            (
            <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
              {peakSlot[metricKey].toLocaleString("en-US")} vehicles
              {isSingleDayView ? "" : "/day avg"}
            </span>
            )
          </span>
          {isSingleDayView ? (
            <span>Single-day observation; not a multi-day norm</span>
          ) : (
            <span>Averaged across {peakSlot.observedDaysCount} observed days</span>
          )}
        </div>
      ) : null}
    </section>
  );
}
