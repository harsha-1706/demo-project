"use client";

import { useState } from "react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type {
  VehicleCategoryCode,
  VehicleCategoryDistributionItem,
} from "@/types/traffic";

interface VehicleDistributionChartProps {
  categories: VehicleCategoryDistributionItem[];
  totalVehicles: number;
  observationPeriodLabel: string;
  onResetFilters: () => void;
}

/**
 * Replaces the 7-class donut chart with horizontally ranked proportional bars
 * so every category name, count, and share percentage remains readable without
 * center-label collisions or tooltip overlaps.
 */
export function VehicleDistributionChart({
  categories,
  totalVehicles,
  observationPeriodLabel,
  onResetFilters,
}: VehicleDistributionChartProps) {
  const [highlightedCode, setHighlightedCode] =
    useState<VehicleCategoryCode | null>(null);

  const sortedCategories = [...categories].sort(
    (a, b) => b.totalVehicles - a.totalVehicles
  );

  const activeCategory = highlightedCode
    ? sortedCategories.find((c) => c.code === highlightedCode) ?? null
    : null;

  const maxShare =
    sortedCategories.length > 0
      ? Math.max(...sortedCategories.map((c) => c.percentageShare), 1)
      : 1;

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
                Vehicle Fleet Mix
              </h3>
              <Badge tone="neutral">7 classes</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Proportional distribution across {observationPeriodLabel}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1.5 text-right">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              {activeCategory ? activeCategory.shortName : "Scope Total"}
            </div>
            <div className="font-mono text-sm font-bold text-[#111827] tabular-nums">
              {activeCategory
                ? `${activeCategory.totalVehicles.toLocaleString("en-US")} (${activeCategory.percentageShare.toFixed(1)}%)`
                : totalVehicles.toLocaleString("en-US")}
            </div>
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
        ) : (
          <ul
            aria-label="Vehicle category breakdown"
            className="mt-4 space-y-2"
          >
            {sortedCategories.map((item) => {
              const isActive = highlightedCode === item.code;
              const barWidthPct = Math.max(
                4,
                Math.round((item.percentageShare / maxShare) * 100)
              );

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
                    aria-label={`${item.name}: ${item.totalVehicles.toLocaleString("en-US")} vehicles (${item.percentageShare.toFixed(1)}%)`}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                      isActive
                        ? "border-[#FF6B00]/60 bg-[#FFF0E5]/55"
                        : "border-[#E5E7EB]/80 bg-[#F8FAFC] hover:border-[#CBD5E1] hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate font-semibold text-[#111827]">
                          {item.name}
                        </span>
                      </span>

                      <span className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                        <span className="font-bold text-[#111827]">
                          {item.totalVehicles.toLocaleString("en-US")}
                        </span>
                        <span className="w-12 text-right font-semibold text-[#C2410C]">
                          {item.percentageShare.toFixed(1)}%
                        </span>
                      </span>
                    </div>

                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]/80">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${barWidthPct}%`,
                          backgroundColor: item.color,
                          opacity:
                            highlightedCode !== null && !isActive ? 0.4 : 1,
                        }}
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
