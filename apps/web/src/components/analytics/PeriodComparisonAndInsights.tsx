import { ArrowLeftRight, BarChart3, Info } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type {
  HistoricalInsightItem,
  HistoricalPeriodComparison,
} from "@/types/traffic";

interface PeriodComparisonAndInsightsProps {
  comparison: HistoricalPeriodComparison;
  insights: HistoricalInsightItem[];
}

export function PeriodComparisonAndInsights({
  comparison,
  insights,
}: PeriodComparisonAndInsightsProps) {
  const isAvailable = comparison.status === "available";
  const sign = comparison.absoluteDelta >= 0 ? "+" : "";

  return (
    <section
      aria-label="Period comparison and analytical summary"
      className="grid grid-cols-1 gap-4 xl:grid-cols-12"
    >
      {/* Historical Period Comparison */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#FED7AA] bg-[#FFF0E5]">
                <ArrowLeftRight
                  className="h-4 w-4 text-[#C2410C]"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                  Period Comparison
                </h3>
                <p className="text-xs text-[#64748B]">
                  Equivalent preceding window
                </p>
              </div>
            </div>
            <Badge tone={isAvailable ? "brand" : "neutral"}>
              {isAvailable ? "Comparable" : "Insufficient Data"}
            </Badge>
          </div>

          {!isAvailable ? (
            <div className="mt-4 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                <Info className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                <span>Preceding period comparison unavailable</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                {comparison.reason}
              </p>
              <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-mono text-[#475569]">
                <span>Current coverage: {comparison.currentCoveragePct}%</span>
                <span>Preceding coverage: {comparison.previousCoveragePct}%</span>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <div className="text-xs text-[#64748B]">
                    Selected ({comparison.currentLabel})
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#111827] tabular-nums">
                    {comparison.currentVehicles.toLocaleString("en-US")}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <div className="text-xs text-[#64748B]">
                    Preceding ({comparison.previousLabel})
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#475569] tabular-nums">
                    {comparison.previousVehicles.toLocaleString("en-US")}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#FED7AA] bg-[#FFF0E5]/70 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-[#111827]">
                  Net Difference
                </span>
                <span className="font-mono text-sm font-bold text-[#C2410C] tabular-nums">
                  {sign}
                  {comparison.absoluteDelta.toLocaleString("en-US")} vehicles
                  {comparison.percentageDelta !== null
                    ? ` (${sign}${comparison.percentageDelta.toFixed(1)}%)`
                    : ""}
                </span>
              </div>
            </div>
          )}
        </div>

        <p className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] text-[#64748B]">
          Comparison requires at least 50% observation coverage in both the
          selected and preceding equal-duration windows.
        </p>
      </div>

      {/* Deterministic Historical Insights Panel (No AI/LLM) */}
      <div className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-7">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F5F6F8]">
                <BarChart3
                  className="h-4 w-4 text-[#111827]"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                  Calculated Historical Summary
                </h3>
                <p className="text-xs text-[#64748B]">
                  Deterministic metrics computed directly from selected
                  observations
                </p>
              </div>
            </div>
            <Badge tone="neutral">Rule-Based Summary</Badge>
          </div>

          {insights.length === 0 ? (
            <p className="mt-4 text-xs text-[#64748B]">
              No analytical summary available for the current empty or invalid
              selection.
            </p>
          ) : (
            <dl className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {insights.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3"
                >
                  <dt className="text-xs font-medium text-[#64748B]">
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-sm font-bold text-[#111827]">
                    {item.value}
                  </dd>
                  <dd className="mt-0.5 text-[11px] leading-relaxed text-[#64748B]">
                    {item.detail}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}
