"use client";

import { RefreshCw } from "lucide-react";

interface OperationalStatusStripProps {
  regionLabel?: string;
  monitoredJunctionsCount: number | null;
  highCongestionCount: number | null;
  observationWindowIst: string;
  forecastStatusLabel: string;
  isRefreshing?: boolean;
  isUnavailable?: boolean;
}

/**
 * Compact dark charcoal telemetry strip anchored under the workspace header,
 * summarizing live API scope, high-congestion attention count, IST window, and
 * honest simulated-dataset status without placeholder tickers or fake feeds.
 */
export function OperationalStatusStrip({
  regionLabel = "Bengaluru North",
  monitoredJunctionsCount,
  highCongestionCount,
  observationWindowIst,
  forecastStatusLabel,
  isRefreshing = false,
  isUnavailable = false,
}: OperationalStatusStripProps) {
  const hasAlerts = highCongestionCount !== null && highCongestionCount > 0;

  return (
    <section
      aria-label="Operational control tower status strip"
      className="rounded-xl border border-[#262626] bg-[#171717] px-3.5 py-2.5 text-white shadow-xs sm:px-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 xl:flex-nowrap">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isUnavailable
                  ? "bg-[#94A3B8]"
                  : hasAlerts
                    ? "bg-[#FF6B00]"
                    : "bg-[#16A34A]"
              }`}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
              {regionLabel}
            </span>
          </div>

          <span className="hidden h-3.5 w-px bg-[#2E2E2E] sm:inline-block" />

          <div className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px]">
            <span className="uppercase tracking-wider text-[#94A3B8]">
              Nodes
            </span>
            <span className="font-semibold text-white tabular-nums">
              {monitoredJunctionsCount !== null
                ? `${monitoredJunctionsCount} active`
                : "Unavailable"}
            </span>
          </div>

          <span className="hidden h-3.5 w-px bg-[#2E2E2E] md:inline-block" />

          <div className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px]">
            <span className="uppercase tracking-wider text-[#94A3B8]">
              Attention
            </span>
            {highCongestionCount === null ? (
              <span className="font-semibold text-[#94A3B8]">--</span>
            ) : hasAlerts ? (
              <span className="rounded bg-[#DC2626]/20 px-1.5 py-0.5 font-semibold text-[#FCA5A5] tabular-nums">
                {highCongestionCount} high / severe
              </span>
            ) : (
              <span className="rounded bg-[#16A34A]/20 px-1.5 py-0.5 font-semibold text-[#86EFAC] tabular-nums">
                0 alerts
              </span>
            )}
          </div>

          <span className="hidden h-3.5 w-px bg-[#2E2E2E] xl:inline-block" />

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span className="uppercase tracking-wider text-[#94A3B8]">
              Window (IST)
            </span>
            <span className="font-medium text-[#E2E8F0] tabular-nums">
              {observationWindowIst}
            </span>
          </div>

          <span className="hidden h-3.5 w-px bg-[#2E2E2E] xl:inline-block" />

          <div className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px]">
            <span className="uppercase tracking-wider text-[#94A3B8]">
              Forecast
            </span>
            <span className="font-medium text-[#DDD6FE] tabular-nums">
              {forecastStatusLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isRefreshing ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#333333] bg-[#222222] px-2 py-0.5 font-mono text-[11px] font-medium text-[#CBD5E1]">
              <RefreshCw
                className="h-3 w-3 animate-spin text-[#FF6B00]"
                aria-hidden="true"
              />
              <span>Syncing</span>
            </span>
          ) : null}
          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#FF6B00]/40 bg-[#FF6B00]/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDBA74]">
            Simulated Dataset
          </span>
        </div>
      </div>
    </section>
  );
}
