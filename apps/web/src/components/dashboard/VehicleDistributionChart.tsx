"use client";

import { useReducedMotion } from "framer-motion";
import { useState, useSyncExternalStore } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  AnalyticsEmptyState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type {
  VehicleCategoryCode,
  VehicleCategoryDistributionItem,
} from "@/types/traffic";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface DistributionTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: VehicleCategoryDistributionItem }>;
}

function DistributionTooltip({ active, payload }: DistributionTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="min-w-[190px] rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-md">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span className="text-xs font-semibold text-[#111827]">
          {item.name}
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#E5E7EB] pt-2">
        <span className="text-xs text-[#64748B]">Count</span>
        <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
          {item.totalVehicles.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-[#64748B]">
        <span>Fleet Share</span>
        <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
          {item.percentageShare.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

interface VehicleDistributionChartProps {
  categories: VehicleCategoryDistributionItem[];
  totalVehicles: number;
  observationPeriodLabel: string;
  onResetFilters: () => void;
}

export function VehicleDistributionChart({
  categories,
  totalVehicles,
  observationPeriodLabel,
  onResetFilters,
}: VehicleDistributionChartProps) {
  const isClient = useIsClient();
  const shouldReduceMotion = useReducedMotion();
  const [highlightedCode, setHighlightedCode] =
    useState<VehicleCategoryCode | null>(null);

  const activeCategory = highlightedCode
    ? categories.find((c) => c.code === highlightedCode) ?? null
    : null;

  return (
    <section
      aria-labelledby="vehicle-distribution-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="vehicle-distribution-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Vehicle Distribution
              </h3>
              <Badge tone="neutral">7 classes</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Fleet mix across {observationPeriodLabel}
            </p>
          </div>
        </div>

        {totalVehicles === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No vehicle distribution data"
              description="Total observed vehicles for the current selection is zero."
              onResetFilters={onResetFilters}
            />
          </div>
        ) : !isClient ? (
          <div className="mt-4">
            <AnalyticsLoadingState heightClass="h-[240px]" />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {/* Donut Chart with Centered Reconciled Total */}
            <div className="relative mx-auto h-[210px] w-full max-w-[260px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="totalVehicles"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={88}
                    paddingAngle={2}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={500}
                    onMouseEnter={(_, index) => {
                      const target = categories[index];
                      if (target) setHighlightedCode(target.code);
                    }}
                    onMouseLeave={() => setHighlightedCode(null)}
                  >
                    {categories.map((entry) => {
                      const isDimmed =
                        highlightedCode !== null &&
                        highlightedCode !== entry.code;
                      return (
                        <Cell
                          key={entry.code}
                          fill={entry.color}
                          fillOpacity={isDimmed ? 0.3 : 1}
                          className="cursor-pointer transition-opacity duration-200 focus:outline-none"
                        />
                      );
                    })}
                  </Pie>
                  <Tooltip content={<DistributionTooltip />} />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xl font-bold tracking-tight text-[#111827] tabular-nums">
                  {activeCategory
                    ? activeCategory.totalVehicles.toLocaleString("en-US")
                    : totalVehicles.toLocaleString("en-US")}
                </span>
                <span className="max-w-[110px] truncate text-[11px] font-medium text-[#64748B]">
                  {activeCategory
                    ? `${activeCategory.shortName} (${activeCategory.percentageShare.toFixed(1)}%)`
                    : "Total Vehicles"}
                </span>
              </div>
            </div>

            {/* Interactive Category Legend (Keyboard & Hover Accessible) */}
            <ul
              aria-label="Vehicle category breakdown"
              className="grid grid-cols-1 gap-1.5"
            >
              {categories.map((item) => {
                const isActive = highlightedCode === item.code;
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlightedCode(item.code)}
                      onMouseLeave={() => setHighlightedCode(null)}
                      onFocus={() => setHighlightedCode(item.code)}
                      onBlur={() => setHighlightedCode(null)}
                      onClick={() =>
                        setHighlightedCode((prev) =>
                          prev === item.code ? null : item.code
                        )
                      }
                      aria-pressed={isActive}
                      aria-label={`${item.name}: ${item.totalVehicles.toLocaleString("en-US")} (${item.percentageShare.toFixed(1)}%)`}
                      title={item.name}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                        isActive
                          ? "border-[#FED7AA] bg-[#FFF0E5]"
                          : "border-transparent bg-[#F8FAFC] hover:border-[#E5E7EB]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium text-[#111827]">
                          {item.shortName}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                        <span className="font-semibold text-[#111827]">
                          {item.totalVehicles.toLocaleString("en-US")}
                        </span>
                        <span className="w-12 text-right text-[#64748B]">
                          {item.percentageShare.toFixed(1)}%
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
