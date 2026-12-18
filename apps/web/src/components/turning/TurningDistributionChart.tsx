"use client";

import { useReducedMotion } from "framer-motion";
import { useState, useSyncExternalStore } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  AnalyticsEmptyState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type { TurningDirection, TurningDirectionSummary } from "@/types/traffic";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface TurningTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TurningDirectionSummary }>;
}

function TurningTooltip({ active, payload }: TurningTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="min-w-[180px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span className="text-xs font-semibold text-[#111827]">
          {item.label}
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2 text-xs">
        <span className="text-[#64748B]">Movements</span>
        <span className="font-mono font-bold text-[#111827] tabular-nums">
          {item.count.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Share</span>
        <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
          {item.percentageShare.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

interface TurningDistributionChartProps {
  directions: TurningDirectionSummary[];
  totalClassifiedMovements: number;
  observationPeriodLabel: string;
  onResetFilters: () => void;
}

export function TurningDistributionChart({
  directions,
  totalClassifiedMovements,
  observationPeriodLabel,
  onResetFilters,
}: TurningDistributionChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();
  const [highlighted, setHighlighted] = useState<TurningDirection | null>(null);

  const activeItem = highlighted
    ? directions.find((d) => d.direction === highlighted) ?? null
    : null;

  return (
    <section
      aria-labelledby="turning-distribution-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="turning-distribution-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Turning Distribution
              </h3>
              <Badge tone="neutral">3 movements</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Classified directional shares ({observationPeriodLabel})
            </p>
          </div>
        </div>

        {totalClassifiedMovements === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No turning distribution data"
              description="Zero classified movements in the selected junction and time window."
              onResetFilters={onResetFilters}
            />
          </div>
        ) : !isClient ? (
          <div className="mt-4">
            <AnalyticsLoadingState heightClass="h-[220px]" />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            <div className="relative mx-auto h-[210px] w-full max-w-[240px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={directions}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={86}
                    paddingAngle={3}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={500}
                    onMouseEnter={(_, index) => {
                      const target = directions[index];
                      if (target) setHighlighted(target.direction);
                    }}
                    onMouseLeave={() => setHighlighted(null)}
                  >
                    {directions.map((item) => (
                      <Cell
                        key={item.direction}
                        fill={item.color}
                        fillOpacity={
                          highlighted && highlighted !== item.direction
                            ? 0.3
                            : 1
                        }
                        className="cursor-pointer transition-opacity duration-200"
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<TurningTooltip />} />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xl font-bold text-[#111827] tabular-nums">
                  {activeItem
                    ? activeItem.count.toLocaleString("en-US")
                    : totalClassifiedMovements.toLocaleString("en-US")}
                </span>
                <span className="max-w-[120px] truncate text-[11px] font-medium text-[#64748B]">
                  {activeItem
                    ? `${activeItem.label} (${activeItem.percentageShare.toFixed(1)}%)`
                    : "Classified Movements"}
                </span>
              </div>
            </div>

            <ul
              aria-label="Turning direction legend"
              className="space-y-1.5"
            >
              {directions.map((item) => {
                const isActive = highlighted === item.direction;
                return (
                  <li key={item.direction}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlighted(item.direction)}
                      onMouseLeave={() => setHighlighted(null)}
                      onFocus={() => setHighlighted(item.direction)}
                      onBlur={() => setHighlighted(null)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                        isActive
                          ? "border-[#FED7AA] bg-[#FFF0E5]"
                          : "border-[#E5E7EB] bg-[#F8FAFC] hover:bg-white"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold text-[#111827]">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span>{item.label}</span>
                      </span>
                      <span className="font-mono tabular-nums">
                        <strong className="text-[#111827]">
                          {item.count.toLocaleString("en-US")}
                        </strong>{" "}
                        <span className="text-[#64748B]">
                          ({item.percentageShare.toFixed(1)}%)
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
