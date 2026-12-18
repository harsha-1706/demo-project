"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import type {
  JunctionTurningRow,
  TurningPatternsFilterState,
} from "@/types/traffic";

interface TurningMovementTableProps {
  rows: JunctionTurningRow[];
  sortBy: TurningPatternsFilterState["sortBy"];
  sortOrder: TurningPatternsFilterState["sortOrder"];
  onToggleSort: (column: TurningPatternsFilterState["sortBy"]) => void;
  onResetFilters: () => void;
}

export function TurningMovementTable({
  rows,
  sortBy,
  sortOrder,
  onToggleSort,
  onResetFilters,
}: TurningMovementTableProps) {
  const totals = rows.reduce(
    (acc, r) => ({
      left: acc.left + r.left,
      straight: acc.straight + r.straight,
      right: acc.right + r.right,
      total: acc.total + r.totalClassified,
    }),
    { left: 0, straight: 0, right: 0, total: 0 }
  );

  const renderSort = (col: TurningPatternsFilterState["sortBy"]) => {
    if (sortBy !== col) return null;
    return sortOrder === "desc" ? (
      <ArrowDown className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
    );
  };

  return (
    <section
      aria-labelledby="turning-table-heading"
      className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3
            id="turning-table-heading"
            className="text-base font-semibold tracking-tight text-[#111827]"
          >
            Detailed Turning Movement Breakdown
          </h3>
          <p className="mt-1 text-xs text-[#64748B]">
            Classified directional counts and shares per monitored junction
            (reconciled dynamically)
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4">
          <AnalyticsEmptyState
            title="No turning movement rows"
            description="Adjust junction or period filters to inspect turning statistics."
            onResetFilters={onResetFilters}
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-xs font-semibold text-[#64748B]">
                <th scope="col" className="pb-3 pr-3">
                  <button
                    type="button"
                    onClick={() => onToggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Junction</span>
                    {renderSort("name")}
                  </button>
                </th>
                <th scope="col" className="pb-3 pr-3 text-right">
                  <button
                    type="button"
                    onClick={() => onToggleSort("left")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Left Turns</span>
                    {renderSort("left")}
                  </button>
                </th>
                <th scope="col" className="pb-3 pr-3 text-right">
                  <button
                    type="button"
                    onClick={() => onToggleSort("straight")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Straight</span>
                    {renderSort("straight")}
                  </button>
                </th>
                <th scope="col" className="pb-3 pr-3 text-right">
                  <button
                    type="button"
                    onClick={() => onToggleSort("right")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Right Turns</span>
                    {renderSort("right")}
                  </button>
                </th>
                <th scope="col" className="pb-3 text-right">
                  <button
                    type="button"
                    onClick={() => onToggleSort("total")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Total Classified</span>
                    {renderSort("total")}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {rows.map((row) => (
                <tr key={row.junctionId} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 pr-3 align-middle">
                    <div className="font-semibold text-[#111827]">
                      {row.name}
                    </div>
                    <div className="font-mono text-xs text-[#64748B]">
                      {row.code} &middot; {row.corridor}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-right align-middle font-mono tabular-nums">
                    <span className="font-semibold text-[#0369A1]">
                      {row.left.toLocaleString("en-US")}
                    </span>
                    <span className="ml-1.5 text-xs text-[#64748B]">
                      ({row.leftShare.toFixed(1)}%)
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-right align-middle font-mono tabular-nums">
                    <span className="font-semibold text-[#C2410C]">
                      {row.straight.toLocaleString("en-US")}
                    </span>
                    <span className="ml-1.5 text-xs text-[#64748B]">
                      ({row.straightShare.toFixed(1)}%)
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-right align-middle font-mono tabular-nums">
                    <span className="font-semibold text-[#6D28D9]">
                      {row.right.toLocaleString("en-US")}
                    </span>
                    <span className="ml-1.5 text-xs text-[#64748B]">
                      ({row.rightShare.toFixed(1)}%)
                    </span>
                  </td>
                  <td className="py-3 text-right align-middle font-mono font-bold text-[#111827] tabular-nums">
                    {row.totalClassified.toLocaleString("en-US")}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#E5E7EB] bg-[#F8FAFC] font-semibold">
                <td className="py-3 pr-3 text-xs uppercase tracking-wide text-[#475569]">
                  Total ({rows.length}{" "}
                  {rows.length === 1 ? "junction" : "junctions"})
                </td>
                <td className="py-3 pr-3 text-right font-mono text-[#0369A1] tabular-nums">
                  {totals.left.toLocaleString("en-US")}
                </td>
                <td className="py-3 pr-3 text-right font-mono text-[#C2410C] tabular-nums">
                  {totals.straight.toLocaleString("en-US")}
                </td>
                <td className="py-3 pr-3 text-right font-mono text-[#6D28D9] tabular-nums">
                  {totals.right.toLocaleString("en-US")}
                </td>
                <td className="py-3 text-right font-mono text-[#111827] tabular-nums">
                  {totals.total.toLocaleString("en-US")}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
