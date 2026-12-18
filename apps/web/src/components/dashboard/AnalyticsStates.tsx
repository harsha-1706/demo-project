import { AlertCircle, BarChart2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { PulseButton } from "@/components/ui/PulseButton";

interface AnalyticsErrorStateProps {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
}

export function AnalyticsErrorState({
  title = "Unable to load live traffic analytics",
  message,
  code,
  onRetry,
}: AnalyticsErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-6 py-8 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#FECACA] bg-white text-[#DC2626] shadow-xs">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <h4 className="text-sm font-semibold text-[#111827]">{title}</h4>
        {code ? (
          <Badge tone="high" className="font-mono text-[11px]">
            {code}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[#7F1D1D]">
        {message}
      </p>
      {onRetry ? (
        <div className="mt-4">
          <PulseButton variant="outline" showArrow={false} onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry API Request</span>
          </PulseButton>
        </div>
      ) : null}
    </div>
  );
}

interface AnalyticsEmptyStateProps {
  title: string;
  description: string;
  onResetFilters?: () => void;
}

export function AnalyticsEmptyState({
  title,
  description,
  onResetFilters,
}: AnalyticsEmptyStateProps) {
  return (
    <div
      role="status"
      className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-8 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#64748B] shadow-xs">
        <BarChart2 className="h-5 w-5" aria-hidden="true" />
      </div>
      <h4 className="mt-3 text-sm font-semibold text-[#111827]">{title}</h4>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
        {description}
      </p>
      {onResetFilters ? (
        <div className="mt-4">
          <PulseButton variant="outline" onClick={onResetFilters}>
            Reset Observation Filters
          </PulseButton>
        </div>
      ) : null}
    </div>
  );
}

export function AnalyticsLoadingState({
  heightClass = "h-[280px]",
}: {
  heightClass?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading traffic analytics"
      className={`w-full animate-pulse rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-4 ${heightClass}`}
    >
      <div className="flex h-full flex-col justify-between">
        <div className="h-4 w-40 rounded bg-[#E5E7EB]" />
        <div className="grid grid-cols-6 items-end gap-3 py-4">
          <div className="h-16 rounded bg-[#E5E7EB]" />
          <div className="h-24 rounded bg-[#E5E7EB]" />
          <div className="h-32 rounded bg-[#E5E7EB]" />
          <div className="h-28 rounded bg-[#E5E7EB]" />
          <div className="h-20 rounded bg-[#E5E7EB]" />
          <div className="h-14 rounded bg-[#E5E7EB]" />
        </div>
        <div className="h-3 w-56 rounded bg-[#E5E7EB]" />
      </div>
    </div>
  );
}
