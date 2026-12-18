"use client";

import { useReducedMotion } from "framer-motion";
import { useSyncExternalStore } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  AnalyticsEmptyState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type { CongestionDistributionItem } from "@/types/traffic";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface CongestionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: CongestionDistributionItem }>;
}

function CongestionTooltip({ active, payload }: CongestionTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="min-w-[170px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span className="text-xs font-semibold text-[#111827]">
          {item.label} Congestion
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2 text-xs">
        <span className="text-[#64748B]">Junctions</span>
        <span className="font-mono font-bold text-[#111827] tabular-nums">
          {item.count} ({item.percentageShare.toFixed(1)}%)
        </span>
      </div>
    </div>
  );
}

interface CongestionDistributionCardProps {
  items: CongestionDistributionItem[];
  totalJunctions: number;
  observationPeriodLabel: string;
}

export function CongestionDistributionCard({
  items,
  totalJunctions,
  observationPeriodLabel,
}: CongestionDistributionCardProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();
  const nonZeroItems = items.filter((item) => item.count > 0);

  return (
    <section
      aria-labelledby="congestion-distribution-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="congestion-distribution-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Congestion Distribution
              </h3>
              <Badge tone="neutral">Illustrative</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Severity tiers across {observationPeriodLabel}
            </p>
          </div>
        </div>

        {totalJunctions === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No junctions in selected scope"
              description="Clear search or congestion filters to view severity distribution."
            />
          </div>
        ) : !isClient ? (
          <div className="mt-4">
            <AnalyticsLoadingState heightClass="h-[220px]" />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            <div className="relative mx-auto h-[190px] w-full max-w-[230px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={nonZeroItems}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={78}
                    paddingAngle={3}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={500}
                  >
                    {nonZeroItems.map((item) => (
                      <Cell key={item.key} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<CongestionTooltip />} />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-bold text-[#111827] tabular-nums">
                  {totalJunctions}
                </span>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {totalJunctions === 1 ? "Junction" : "Junctions"}
                </span>
              </div>
            </div>

            <ul
              aria-label="Congestion tier breakdown"
              className="space-y-2"
            >
              {items.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-semibold text-[#111827]">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#475569]">
                    <strong className="text-[#111827]">{item.count}</strong>{" "}
                    ({item.percentageShare.toFixed(1)}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] leading-relaxed text-[#64748B]">
        Classifications reflect simulated volume-to-capacity ratios
        (congestion index) and are not measured field authority ratings.
      </p>
    </section>
  );
}
