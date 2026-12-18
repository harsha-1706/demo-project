"use client";

import { RotateCcw, SlidersHorizontal } from "lucide-react";
import type { LiveTimeWindowId, LiveTimeWindowOption } from "@/lib/api-mappers";
import type { JunctionDto } from "@/types/api";
import type { AggregationIntervalMinutes } from "@/types/traffic";

const INTERVAL_OPTIONS: readonly {
  value: AggregationIntervalMinutes;
  label: string;
}[] = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "60 min" },
];

export interface LiveObservationFilterState {
  junctionId: string;
  windowId: LiveTimeWindowId;
  intervalMinutes: AggregationIntervalMinutes;
  junctionSort: "desc" | "asc";
}

interface ObservationFiltersProps {
  junctions: readonly JunctionDto[];
  windowOptions: readonly LiveTimeWindowOption[];
  filters: LiveObservationFilterState;
  isDefaultFilters: boolean;
  onChangeJunction: (junctionId: string) => void;
  onChangeWindow: (windowId: LiveTimeWindowId) => void;
  onChangeInterval: (intervalMinutes: AggregationIntervalMinutes) => void;
  onReset: () => void;
}

export function ObservationFilters({
  junctions,
  windowOptions,
  filters,
  isDefaultFilters,
  onChangeJunction,
  onChangeWindow,
  onChangeInterval,
  onReset,
}: ObservationFiltersProps) {
  return (
    <section
      aria-label="Observation filters"
      className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* Junction scope selector */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="filter-junction"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[#C2410C]"
                aria-hidden="true"
              />
              <span>Junction Scope</span>
            </label>
            <select
              id="filter-junction"
              value={filters.junctionId}
              onChange={(e) => onChangeJunction(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] transition-colors hover:border-[#CBD5E1] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
            >
              <option value="all">
                All Demo Junctions ({junctions.length})
              </option>
              {junctions.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} ({j.code})
                </option>
              ))}
            </select>
          </div>

          {/* Observation period selector */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="filter-window"
              className="text-xs font-semibold text-[#111827]"
            >
              Observation Period
            </label>
            <select
              id="filter-window"
              value={filters.windowId}
              onChange={(e) =>
                onChangeWindow(e.target.value as LiveTimeWindowId)
              }
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] transition-colors hover:border-[#CBD5E1] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
            >
              {windowOptions.map((win) => (
                <option key={win.id} value={win.id}>
                  {win.label}
                </option>
              ))}
            </select>
          </div>

          {/* Aggregation interval selector */}
          <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
            <span
              id="filter-interval-label"
              className="text-xs font-semibold text-[#111827]"
            >
              Aggregation Interval
            </span>
            <div
              role="group"
              aria-labelledby="filter-interval-label"
              className="grid h-9 grid-cols-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5"
            >
              {INTERVAL_OPTIONS.map((option) => {
                const isSelected = filters.intervalMinutes === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onChangeInterval(option.value)}
                    className={`rounded-md text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                      isSelected
                        ? "bg-[#171717] text-white shadow-xs"
                        : "text-[#64748B] hover:text-[#111827]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Reset Filters Button */}
        <div className="flex shrink-0 items-center justify-end">
          <button
            type="button"
            disabled={isDefaultFilters}
            onClick={onReset}
            className={`group inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
              isDefaultFilters
                ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] text-[#94A3B8]"
                : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C] active:scale-[0.98]"
            }`}
          >
            <RotateCcw
              className={`h-3.5 w-3.5 transition-transform duration-300 ${
                isDefaultFilters ? "" : "group-hover:-rotate-45"
              }`}
              aria-hidden="true"
            />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>
    </section>
  );
}
