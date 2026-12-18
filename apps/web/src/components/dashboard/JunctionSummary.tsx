"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import type { JunctionOverviewRow } from "@/types/traffic";

interface JunctionSummaryProps {
  rows: JunctionOverviewRow[];
  sortOrder: "desc" | "asc";
  onToggleSort: () => void;
  onSelectJunction: (junctionId: string) => void;
  selectedJunctionId: string;
  onResetFilters: () => void;
}

export function JunctionSummary({
  rows,
  sortOrder,
  onToggleSort,
  onSelectJunction,
  selectedJunctionId,
  onResetFilters,
}: JunctionSummaryProps) {
  const totalJunctionVehicles = rows.reduce(
    (sum, r) => sum + r.observedVehicles,
    0
  );

  return (
    <section
      aria-labelledby="junction-overview-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="junction-overview-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Junction Overview
              </h3>
              <Badge tone="neutral">Summary</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Observed vehicle totals and congestion classifications per demo
              junction (click a row to focus)
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleSort}
            aria-label={`Sort junctions by observed vehicles (${
              sortOrder === "desc" ? "highest first" : "lowest first"
            })`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#111827] transition-colors hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
          >
            <span>Volume</span>
            {sortOrder === "desc" ? (
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No junction records available"
              description="No simulated observations matched the selected junction and period."
              onResetFilters={onResetFilters}
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-xs font-semibold text-[#64748B]">
                  <th scope="col" className="pb-2.5 pr-3">
                    Junction
                  </th>
                  <th scope="col" className="hidden pb-2.5 pr-3 sm:table-cell">
                    Observation Period
                  </th>
                  <th scope="col" className="pb-2.5 pr-3 text-right">
                    Observed Vehicles
                  </th>
                  <th scope="col" className="pb-2.5 text-right">
                    Congestion
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/80">
                {rows.map((row) => {
                  const isFocused = selectedJunctionId === row.junctionId;

                  return (
                    <tr
                      key={row.junctionId}
                      onClick={() =>
                        onSelectJunction(
                          isFocused ? "all" : row.junctionId
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isFocused
                          ? "bg-[#FFF0E5]/70"
                          : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <td className="py-3 pr-3 align-top">
                        <div className="font-semibold text-[#111827]">
                          {row.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
                          <span className="font-mono text-[#475569]">
                            {row.code}
                          </span>
                          <span>&middot;</span>
                          <span>{row.corridor}</span>
                        </div>
                      </td>

                      <td className="hidden py-3 pr-3 align-middle font-mono text-xs text-[#64748B] tabular-nums sm:table-cell">
                        {row.observationPeriodLabel}
                      </td>

                      <td className="py-3 pr-3 text-right align-middle font-mono text-sm font-semibold text-[#111827] tabular-nums">
                        {row.observedVehicles.toLocaleString("en-US")}
                      </td>

                      <td className="py-3 text-right align-middle">
                        <CongestionBadge level={row.congestionLevel} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {rows.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
          <span>
            Showing {rows.length}{" "}
            {rows.length === 1 ? "junction" : "demo junctions"}
          </span>
          <span className="font-mono tabular-nums">
            Sum:{" "}
            <strong className="text-[#111827]">
              {totalJunctionVehicles.toLocaleString("en-US")}
            </strong>{" "}
            vehicles
          </span>
        </div>
      ) : null}
    </section>
  );
}
