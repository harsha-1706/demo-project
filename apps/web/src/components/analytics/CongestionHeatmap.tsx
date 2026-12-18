"use client";

import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import type {
  CongestionHeatmapColumn,
  CongestionHeatmapRow,
  CongestionLevel,
} from "@/types/traffic";

function getHeatmapCellStyle(level: CongestionLevel): {
  bg: string;
  text: string;
  border: string;
  shortCode: string;
  label: string;
} {
  switch (level) {
    case "low":
      return {
        bg: "bg-[#DCFCE7]",
        text: "text-[#166534]",
        border: "border-[#BBF7D0]",
        shortCode: "L",
        label: "Low",
      };
    case "moderate":
      return {
        bg: "bg-[#FEF3C7]",
        text: "text-[#92400E]",
        border: "border-[#FDE68A]",
        shortCode: "M",
        label: "Moderate",
      };
    case "high":
      return {
        bg: "bg-[#FEE2E2]",
        text: "text-[#991B1B]",
        border: "border-[#FECACA]",
        shortCode: "H",
        label: "High",
      };
    case "severe":
      return {
        bg: "bg-[#DC2626]",
        text: "text-white",
        border: "border-[#B91C1C]",
        shortCode: "S",
        label: "Severe",
      };
    default:
      return {
        bg: "bg-[#F1F5F9]",
        text: "text-[#64748B]",
        border: "border-[#E2E8F0]",
        shortCode: "—",
        label: "Missing",
      };
  }
}

interface CongestionHeatmapProps {
  columns: CongestionHeatmapColumn[];
  rows: CongestionHeatmapRow[];
  hasCongestionData: boolean;
  onResetFilters: () => void;
}

export function CongestionHeatmap({
  columns,
  rows,
  hasCongestionData,
  onResetFilters,
}: CongestionHeatmapProps) {
  return (
    <section
      aria-labelledby="congestion-heatmap-heading"
      className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id="congestion-heatmap-heading"
              className="text-base font-semibold tracking-tight text-[#111827]"
            >
              Congestion History Heatmap
            </h3>
            <Badge tone="neutral">Index Thresholds</Badge>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Average simulated congestion classification per junction across time
            periods (L = Low, M = Moderate, H = High, S = Severe)
          </p>
        </div>

        <div
          aria-label="Heatmap severity legend"
          className="flex flex-wrap items-center gap-2 text-xs"
        >
          <span className="inline-flex items-center gap-1 rounded border border-[#BBF7D0] bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#166534]">
            L &middot; Low
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 font-semibold text-[#92400E]">
            M &middot; Moderate
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEE2E2] px-2 py-0.5 font-semibold text-[#991B1B]">
            H &middot; High
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[#B91C1C] bg-[#DC2626] px-2 py-0.5 font-semibold text-white">
            S &middot; Severe
          </span>
        </div>
      </div>

      {!hasCongestionData || rows.length === 0 || columns.length === 0 ? (
        <div className="mt-4">
          <AnalyticsEmptyState
            title="Congestion history unavailable for selection"
            description="No congestion index observations exist for the selected dates or junction."
            onResetFilters={onResetFilters}
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto pb-1">
          <table
            aria-label="Junction congestion history matrix"
            className="w-full border-separate border-spacing-1 text-xs"
          >
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 min-w-[170px] bg-white pr-3 text-left font-semibold text-[#475569]"
                >
                  Junction
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    title={col.fullLabel}
                    className="min-w-[56px] pb-1 text-center font-mono font-medium text-[#64748B]"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.junctionId}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white pr-3 text-left font-semibold text-[#111827]"
                  >
                    <div className="truncate max-w-[180px]" title={row.name}>
                      {row.name}
                    </div>
                    <div className="font-mono text-[11px] font-normal text-[#64748B]">
                      {row.code}
                    </div>
                  </th>
                  {row.cells.map((cell, idx) => {
                    const st = getHeatmapCellStyle(cell.congestionLevel);
                    const colFull = columns[idx]?.fullLabel ?? cell.columnKey;
                    const tooltipText =
                      cell.averageCongestionIndex !== null
                        ? `${row.name} (${colFull}): ${st.label} (avg index ${cell.averageCongestionIndex.toFixed(2)}, ${cell.observedVehicles.toLocaleString("en-US")} vehicles)`
                        : `${row.name} (${colFull}): Missing observation`;

                    return (
                      <td key={cell.columnKey} className="text-center">
                        <div
                          tabIndex={0}
                          title={tooltipText}
                          aria-label={tooltipText}
                          className={`flex h-9 items-center justify-center rounded-md border font-mono text-xs font-bold transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${st.bg} ${st.text} ${st.border}`}
                        >
                          {st.shortCode}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
