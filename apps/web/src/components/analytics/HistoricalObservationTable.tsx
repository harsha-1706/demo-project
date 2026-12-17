"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import type { HistoricalObservationTableRow } from "@/types/traffic";

interface HistoricalObservationTableProps {
  rows: HistoricalObservationTableRow[];
  totalRows: number;
  currentPage: number;
  totalPages: number;
  sortBy: "timestamp" | "vehicles";
  sortOrder: "desc" | "asc";
  onToggleSort: (col: "timestamp" | "vehicles") => void;
  onChangePage: (nextPage: number) => void;
  onResetFilters: () => void;
}

export function HistoricalObservationTable({
  rows,
  totalRows,
  currentPage,
  totalPages,
  sortBy,
  sortOrder,
  onToggleSort,
  onChangePage,
  onResetFilters,
}: HistoricalObservationTableProps) {
  const renderSort = (col: "timestamp" | "vehicles") => {
    if (sortBy !== col) return null;
    return sortOrder === "desc" ? (
      <ArrowDown className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
    );
  };

  return (
    <section
      aria-labelledby="historical-table-heading"
      className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3
            id="historical-table-heading"
            className="text-base font-semibold tracking-tight text-[#111827]"
          >
            Detailed Historical Observations
          </h3>
          <p className="mt-1 text-xs text-[#64748B]">
            Stored 15-minute simulated interval records matching active filters
          </p>
        </div>
        <span className="font-mono text-xs text-[#64748B] tabular-nums">
          {totalRows.toLocaleString("en-US")} matching records
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4">
          <AnalyticsEmptyState
            title="No observation records found"
            description="No stored intervals exist for the selected date range, junction, or vehicle category."
            onResetFilters={onResetFilters}
          />
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-xs font-semibold text-[#64748B]">
                  <th scope="col" className="pb-3 pr-3">
                    <button
                      type="button"
                      onClick={() => onToggleSort("timestamp")}
                      className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                    >
                      <span>Observation Timestamp (IST)</span>
                      {renderSort("timestamp")}
                    </button>
                  </th>
                  <th scope="col" className="pb-3 pr-3">
                    Junction
                  </th>
                  <th scope="col" className="pb-3 pr-3 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleSort("vehicles")}
                      className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                    >
                      <span>Observed Vehicles</span>
                      {renderSort("vehicles")}
                    </button>
                  </th>
                  <th scope="col" className="hidden pb-3 pr-3 md:table-cell">
                    Top Vehicle Class
                  </th>
                  <th scope="col" className="pb-3 pr-3">
                    Congestion
                  </th>
                  <th scope="col" className="hidden pb-3 text-right sm:table-cell">
                    Interval
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {rows.map((row) => (
                  <tr key={row.observationId} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-3 align-middle font-mono text-xs text-[#111827] tabular-nums">
                      {row.timestampLabelIst}
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <div className="font-semibold text-[#111827]">
                        {row.junctionName}
                      </div>
                      <div className="font-mono text-xs text-[#64748B]">
                        {row.junctionCode}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-right align-middle font-mono font-semibold text-[#111827] tabular-nums">
                      {row.observedVehicles.toLocaleString("en-US")}
                    </td>
                    <td className="hidden py-3 pr-3 align-middle text-xs text-[#475569] md:table-cell">
                      <span className="font-medium text-[#111827]">
                        {row.dominantCategoryLabel}
                      </span>{" "}
                      <span className="font-mono text-[#64748B] tabular-nums">
                        ({row.dominantCategoryCount.toLocaleString("en-US")})
                      </span>
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <CongestionBadge level={row.congestionLevel} />
                    </td>
                    <td className="hidden py-3 text-right align-middle font-mono text-xs text-[#64748B] sm:table-cell">
                      {row.intervalMinutes} min
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3 text-xs">
            <span className="font-mono text-[#64748B] tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onChangePage(currentPage - 1)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-semibold text-[#111827] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => onChangePage(currentPage + 1)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-semibold text-[#111827] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
