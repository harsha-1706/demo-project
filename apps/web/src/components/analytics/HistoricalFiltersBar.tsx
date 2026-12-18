"use client";

import { AlertCircle, Calendar, RotateCcw } from "lucide-react";
import {
  DEFAULT_HISTORICAL_CATEGORIES,
  type DynamicHistoricalDatePreset,
  type HistoricalCategoryOption,
} from "@/lib/historical-api-transforms";
import type {
  HistoricalAggregationInterval,
  HistoricalDatePresetId,
  HistoricalFilterState,
  HistoricalValidationResult,
  JunctionMetadata,
  VehicleCategoryCode,
} from "@/types/traffic";

const INTERVAL_OPTIONS: readonly {
  value: HistoricalAggregationInterval;
  label: string;
}[] = [
  { value: 15, label: "15m" },
  { value: 30, label: "30m" },
  { value: 60, label: "60m" },
  { value: 1440, label: "1d" },
];

interface HistoricalFiltersBarProps {
  junctions: readonly JunctionMetadata[];
  availableStartDateIst: string | null;
  availableEndDateIst: string | null;
  datePresets?: readonly DynamicHistoricalDatePreset[];
  categories?: readonly HistoricalCategoryOption[];
  filters: HistoricalFilterState;
  validation: HistoricalValidationResult;
  isDefaultFilters: boolean;
  onSelectPreset: (presetId: Exclude<HistoricalDatePresetId, "custom">) => void;
  onChangeStartDate: (date: string) => void;
  onChangeEndDate: (date: string) => void;
  onChangeJunction: (junctionId: string) => void;
  onChangeCategory: (categoryCode: "all" | VehicleCategoryCode) => void;
  onChangeInterval: (interval: HistoricalAggregationInterval) => void;
  onReset: () => void;
}

export function HistoricalFiltersBar({
  junctions,
  availableStartDateIst,
  availableEndDateIst,
  datePresets = [],
  categories = DEFAULT_HISTORICAL_CATEGORIES,
  filters,
  validation,
  isDefaultFilters,
  onSelectPreset,
  onChangeStartDate,
  onChangeEndDate,
  onChangeJunction,
  onChangeCategory,
  onChangeInterval,
  onReset,
}: HistoricalFiltersBarProps) {
  return (
    <section
      aria-label="Historical observation filters"
      className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
    >
      {/* Top Row: Anchored Presets + Available Range Context + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
            <Calendar className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
            <span>Archive Presets:</span>
          </span>
          {datePresets.map((preset) => {
            const active = filters.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(preset.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                  active
                    ? "border-[#C2410C] bg-[#FFF0E5] text-[#C2410C]"
                    : "border-[#E5E7EB] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:text-[#111827]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          {filters.presetId === "custom" ? (
            <span className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-xs font-medium text-[#6D28D9]">
              Custom Range
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-[#64748B] tabular-nums">
            {availableStartDateIst && availableEndDateIst
              ? `Available archive: ${availableStartDateIst} to ${availableEndDateIst} IST`
              : "No stored archive window"}
          </span>
          <button
            type="button"
            disabled={isDefaultFilters}
            onClick={onReset}
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
              isDefaultFilters
                ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] text-[#94A3B8]"
                : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C]"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>

      {/* Bottom Row: Start Date, End Date, Junction, Category, Interval */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="hist-start-date"
            className="text-xs font-semibold text-[#111827]"
          >
            Start Date (IST)
          </label>
          <input
            id="hist-start-date"
            name="startDateIst"
            type="date"
            value={filters.startDateIst}
            onChange={(e) => onChangeStartDate(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 font-mono text-sm text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="hist-end-date"
            className="text-xs font-semibold text-[#111827]"
          >
            End Date (IST)
          </label>
          <input
            id="hist-end-date"
            name="endDateIst"
            type="date"
            value={filters.endDateIst}
            onChange={(e) => onChangeEndDate(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 font-mono text-sm text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="hist-junction"
            className="text-xs font-semibold text-[#111827]"
          >
            Junction Scope
          </label>
          <select
            id="hist-junction"
            name="junctionId"
            value={filters.junctionId}
            onChange={(e) => onChangeJunction(e.target.value)}
            className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
          >
            <option value="all">All Demo Junctions ({junctions.length})</option>
            {junctions.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name} ({j.code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="hist-category"
            className="text-xs font-semibold text-[#111827]"
          >
            Vehicle Category
          </label>
          <select
            id="hist-category"
            name="categoryCode"
            value={filters.categoryCode}
            onChange={(e) =>
              onChangeCategory(e.target.value as "all" | VehicleCategoryCode)
            }
            className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#FF6B00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
          >
            <option value="all">All 7 Vehicle Classes</option>
            {categories.map((cat) => (
              <option key={cat.code} value={cat.code}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <span
            id="hist-interval-label"
            className="text-xs font-semibold text-[#111827]"
          >
            Aggregation Interval
          </span>
          <div
            role="group"
            aria-labelledby="hist-interval-label"
            className="grid h-9 grid-cols-4 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5"
          >
            {INTERVAL_OPTIONS.map((opt) => {
              const selected = filters.intervalMinutes === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChangeInterval(opt.value)}
                  className={`rounded-md text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                    selected
                      ? "bg-[#171717] text-white shadow-xs"
                      : "text-[#64748B] hover:text-[#111827]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clear Validation Feedback */}
      {!validation.valid && validation.errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validation.errorMessage}</span>
        </div>
      ) : null}
    </section>
  );
}
