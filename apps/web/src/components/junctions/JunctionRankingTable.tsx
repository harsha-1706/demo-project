"use client";

import { ArrowDown, ArrowUp, Eye, Search } from "lucide-react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import type {
  CongestionFilterValue,
  JunctionOverviewRow,
} from "@/types/traffic";

interface JunctionRankingTableProps {
  rows: JunctionOverviewRow[];
  selectedJunctionId: string | null;
  searchQuery: string;
  congestionFilter: CongestionFilterValue;
  sortBy: "volume" | "name";
  sortOrder: "desc" | "asc";
  onChangeSearch: (value: string) => void;
  onChangeCongestionFilter: (value: CongestionFilterValue) => void;
  onToggleSort: (column: "volume" | "name") => void;
  onSelectJunction: (junctionId: string) => void;
  onResetFilters: () => void;
}

export function JunctionRankingTable({
  rows,
  selectedJunctionId,
  searchQuery,
  congestionFilter,
  sortBy,
  sortOrder,
  onChangeSearch,
  onChangeCongestionFilter,
  onToggleSort,
  onSelectJunction,
  onResetFilters,
}: JunctionRankingTableProps) {
  const renderSortIcon = (column: "volume" | "name") => {
    if (sortBy !== column) return null;
    return sortOrder === "desc" ? (
      <ArrowDown className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
    );
  };

  return (
    <section
      aria-labelledby="junction-ranking-heading"
      className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3
            id="junction-ranking-heading"
            className="text-base font-semibold tracking-tight text-[#111827]"
          >
            Interactive Junction Ranking
          </h3>
          <p className="mt-1 text-xs text-[#64748B]">
            Search, filter by congestion tier, sort by volume or name, and
            inspect full junction analytics.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <label htmlFor="junction-search" className="sr-only">
              Search junctions by name, code, or corridor
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              id="junction-search"
              name="junctionSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Search junction or code..."
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20 sm:w-64"
            />
          </div>

          <div>
            <label htmlFor="junction-congestion-filter" className="sr-only">
              Filter by congestion classification
            </label>
            <select
              id="junction-congestion-filter"
              name="congestionFilter"
              value={congestionFilter}
              onChange={(e) =>
                onChangeCongestionFilter(e.target.value as CongestionFilterValue)
              }
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
            >
              <option value="all">All Congestion Tiers</option>
              <option value="low">Low</option>
              <option value="moderate">Moderate</option>
              <option value="high">High</option>
              <option value="severe">Severe</option>
              <option value="unclassified">Unclassified</option>
            </select>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4">
          <AnalyticsEmptyState
            title="No junctions matched your filters"
            description="Try clearing the junction search text or selecting All Congestion Tiers."
            onResetFilters={onResetFilters}
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-xs font-semibold text-[#64748B]">
                <th scope="col" className="pb-3 pr-3">
                  Code
                </th>
                <th scope="col" className="pb-3 pr-3">
                  <button
                    type="button"
                    onClick={() => onToggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Junction Name</span>
                    {renderSortIcon("name")}
                  </button>
                </th>
                <th scope="col" className="pb-3 pr-3 text-right">
                  <button
                    type="button"
                    onClick={() => onToggleSort("volume")}
                    className="inline-flex items-center gap-1 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Observed Vehicles</span>
                    {renderSortIcon("volume")}
                  </button>
                </th>
                <th scope="col" className="hidden pb-3 pr-3 text-right sm:table-cell">
                  Traffic Share
                </th>
                <th scope="col" className="pb-3 pr-3">
                  Congestion
                </th>
                <th scope="col" className="hidden pb-3 pr-3 md:table-cell">
                  Observation Period
                </th>
                <th scope="col" className="pb-3 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {rows.map((row) => {
                const isSelected = selectedJunctionId === row.junctionId;

                return (
                  <tr
                    key={row.junctionId}
                    className={`transition-colors ${
                      isSelected ? "bg-[#FFF0E5]/70" : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <td className="py-3.5 pr-3 align-middle font-mono text-xs font-medium text-[#475569]">
                      {row.code}
                    </td>

                    <td className="py-3.5 pr-3 align-middle">
                      <div className="font-semibold text-[#111827]">
                        {row.name}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {row.corridor}
                      </div>
                    </td>

                    <td className="py-3.5 pr-3 text-right align-middle font-mono font-semibold text-[#111827] tabular-nums">
                      {row.observedVehicles.toLocaleString("en-US")}
                    </td>

                    <td className="hidden py-3.5 pr-3 text-right align-middle font-mono text-xs text-[#475569] tabular-nums sm:table-cell">
                      {row.percentageOfTotal.toFixed(1)}%
                    </td>

                    <td className="py-3.5 pr-3 align-middle">
                      <CongestionBadge level={row.congestionLevel} />
                    </td>

                    <td className="hidden py-3.5 pr-3 align-middle font-mono text-xs text-[#64748B] tabular-nums md:table-cell">
                      {row.observationPeriodLabel}
                    </td>

                    <td className="py-3.5 text-right align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectJunction(row.junctionId)}
                        aria-pressed={isSelected}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                          isSelected
                            ? "border-[#C2410C] bg-[#C2410C] text-white"
                            : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C]"
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isSelected ? "Selected" : "View Details"}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
