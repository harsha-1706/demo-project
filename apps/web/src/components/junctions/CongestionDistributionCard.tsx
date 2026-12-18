"use client";

import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type { CongestionDistributionItem } from "@/types/traffic";

interface CongestionDistributionCardProps {
  items: CongestionDistributionItem[];
  totalJunctions: number;
  observationPeriodLabel: string;
}

/**
 * Compact stacked severity indicator replacing the redundant congestion
 * donut chart so every tier count and share is immediately scannable.
 */
export function CongestionDistributionCard({
  items,
  totalJunctions,
  observationPeriodLabel,
}: CongestionDistributionCardProps) {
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
                Severity Distribution
              </h3>
              <Badge tone="neutral">{totalJunctions} nodes</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Congestion tiers across {observationPeriodLabel}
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
        ) : (
          <div className="mt-4 space-y-4">
            {/* Stacked Severity Spectrum Bar */}
            <div
              role="img"
              aria-label={`Severity split: ${items
                .map((i) => `${i.label} ${i.count} (${i.percentageShare.toFixed(1)}%)`)
                .join(", ")}`}
              className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
            >
              {items
                .filter((i) => i.count > 0)
                .map((item) => (
                  <div
                    key={item.key}
                    style={{
                      width: `${Math.max(4, item.percentageShare)}%`,
                      backgroundColor: item.color,
                    }}
                    title={`${item.label}: ${item.count} (${item.percentageShare.toFixed(1)}%)`}
                  />
                ))}
            </div>

            <ul
              aria-label="Congestion tier counts"
              className="grid grid-cols-1 gap-2"
            >
              {items.map((item) => (
                <li
                  key={item.key}
                  className="rounded-lg border border-[#E5E7EB]/80 bg-[#F8FAFC] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-[#111827]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.label}</span>
                    </span>
                    <span className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="font-bold text-[#111827]">
                        {item.count} {item.count === 1 ? "node" : "nodes"}
                      </span>
                      <span className="w-12 text-right font-semibold text-[#475569]">
                        {item.percentageShare.toFixed(1)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.percentageShare}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] text-[#64748B]">
        Categorized using backend congestion index thresholds.
      </p>
    </section>
  );
}
