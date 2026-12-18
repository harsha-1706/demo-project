"use client";

import { ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { useState } from "react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type { TurningDirection, TurningDirectionSummary } from "@/types/traffic";

interface TurningDistributionChartProps {
  directions: TurningDirectionSummary[];
  totalClassifiedMovements: number;
  observationPeriodLabel: string;
  onResetFilters: () => void;
}

const DIRECTION_ICONS: Record<TurningDirection, typeof ArrowUp> = {
  left: ArrowLeft,
  straight: ArrowUp,
  right: ArrowRight,
};

/**
 * Three proportional directional movement bars replacing the turning donut
 * chart for zero-overlap readability at all viewport sizes.
 */
export function TurningDistributionChart({
  directions,
  totalClassifiedMovements,
  observationPeriodLabel,
  onResetFilters,
}: TurningDistributionChartProps) {
  const [highlighted, setHighlighted] = useState<TurningDirection | null>(null);

  const ordered = [...directions].sort((a, b) => b.count - a.count);
  const activeItem = highlighted
    ? ordered.find((d) => d.direction === highlighted) ?? null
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
                Movement Split
              </h3>
              <Badge tone="neutral">Proportional Bars</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Classified directional shares ({observationPeriodLabel})
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1.5 text-right">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              {activeItem ? activeItem.label : "Classified Total"}
            </div>
            <div className="font-mono text-sm font-bold text-[#111827] tabular-nums">
              {activeItem
                ? `${activeItem.count.toLocaleString("en-US")} (${activeItem.percentageShare.toFixed(1)}%)`
                : totalClassifiedMovements.toLocaleString("en-US")}
            </div>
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
        ) : (
          <div className="mt-5 space-y-3">
            {/* Combined Stacked Proportion Bar */}
            <div
              role="img"
              aria-label={`Directional split: ${ordered
                .map((d) => `${d.label} ${d.percentageShare.toFixed(1)}%`)
                .join(", ")}`}
              className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
            >
              {ordered.map((d) => (
                <div
                  key={d.direction}
                  style={{
                    width: `${Math.max(2, d.percentageShare)}%`,
                    backgroundColor: d.color,
                    opacity:
                      highlighted && highlighted !== d.direction ? 0.35 : 1,
                  }}
                  className="transition-all duration-300"
                />
              ))}
            </div>

            <ul
              aria-label="Turning direction breakdown"
              className="space-y-2.5 pt-1"
            >
              {ordered.map((item) => {
                const isActive = highlighted === item.direction;
                const Icon = DIRECTION_ICONS[item.direction];
                return (
                  <li key={item.direction}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlighted(item.direction)}
                      onMouseLeave={() => setHighlighted(null)}
                      onFocus={() => setHighlighted(item.direction)}
                      onBlur={() => setHighlighted(null)}
                      onClick={() =>
                        setHighlighted((prev) =>
                          prev === item.direction ? null : item.direction
                        )
                      }
                      aria-pressed={isActive}
                      className={`w-full rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                        isActive
                          ? "border-[#FF6B00]/60 bg-[#FFF0E5]/55"
                          : "border-[#E5E7EB] bg-[#F8FAFC] hover:border-[#CBD5E1] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 font-semibold text-[#111827]">
                          <span
                            aria-hidden="true"
                            className="flex h-6 w-6 items-center justify-center rounded-md text-white"
                            style={{ backgroundColor: item.color }}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span>{item.label}</span>
                        </span>

                        <span className="flex items-center gap-2.5 font-mono tabular-nums">
                          <span className="font-bold text-[#111827]">
                            {item.count.toLocaleString("en-US")}
                          </span>
                          <span className="w-12 text-right font-semibold text-[#C2410C]">
                            {item.percentageShare.toFixed(1)}%
                          </span>
                        </span>
                      </div>

                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]/80">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(3, item.percentageShare))}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] text-[#64748B]">
        Schematic proportions are computed strictly from classified turning records.
      </p>
    </section>
  );
}
