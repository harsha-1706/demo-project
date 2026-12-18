import type { ReactNode } from "react";
import { InteractiveCard } from "@/components/motion/MotionPrimitives";
import type { BadgeTone } from "@/components/ui/Badge";

export interface KpiCardProps {
  label: string;
  value: string;
  unit: string;
  context: string;
  badgeText?: string;
  tone?: BadgeTone;
  icon: ReactNode;
  footer?: ReactNode;
  kpiCode?: string;
  isAlert?: boolean;
  sparkline?: readonly number[];
}

const ACCENT_TOP_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-[#64748B]",
  brand: "bg-[#FF6B00]",
  low: "bg-[#16A34A]",
  moderate: "bg-[#D97706]",
  high: "bg-[#DC2626]",
  forecast: "bg-[#7C3AED]",
};

const ICON_SURFACE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-[#E5E7EB] bg-[#F5F6F8]",
  brand: "border-[#FED7AA] bg-[#FFF0E5]",
  low: "border-[#BBF7D0] bg-[#F0FDF4]",
  moderate: "border-[#FDE68A] bg-[#FFFBEB]",
  high: "border-[#FECACA] bg-[#FEF2F2]",
  forecast: "border-[#DDD6FE] bg-[#F5F3FF]",
};

const SPARKLINE_STROKE: Record<BadgeTone, string> = {
  neutral: "#475569",
  brand: "#FF6B00",
  low: "#16A34A",
  moderate: "#D97706",
  high: "#DC2626",
  forecast: "#7C3AED",
};

function buildSparklineGeometry(values: readonly number[]): {
  linePoints: string;
  areaPoints: string;
} {
  const width = 200;
  const height = 26;
  const padX = 2;
  const padY = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;

  const coords = values.map((v, idx) => {
    const x =
      values.length === 1
        ? width / 2
        : padX + (idx / (values.length - 1)) * (width - padX * 2);
    const normalized = span === 0 ? 0.5 : (v - min) / span;
    const y = height - padY - normalized * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePoints = coords.map((p) => `${p.x},${p.y}`).join(" ");
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPoints = `${first.x},${height} ${linePoints} ${last.x},${height}`;

  return { linePoints, areaPoints };
}

export function KpiCard({
  label,
  value,
  unit,
  context,
  badgeText,
  tone = "neutral",
  icon,
  footer,
  kpiCode,
  isAlert = false,
  sparkline,
}: KpiCardProps) {
  const hasRealSparkline = Boolean(sparkline && sparkline.length >= 2);
  const sparkGeometry = hasRealSparkline
    ? buildSparklineGeometry(sparkline!)
    : null;
  const strokeColor = SPARKLINE_STROKE[tone];

  return (
    <InteractiveCard
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl border bg-white px-4 py-3.5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${
        isAlert
          ? "border-[#DC2626]/65 ring-1 ring-[#DC2626]/15"
          : "border-[#E5E7EB] hover:border-[#CBD5E1]"
      }`}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[3px] ${ACCENT_TOP_CLASSES[tone]}`}
      />

      <div className="flex items-start justify-between gap-2 pt-0.5">
        <span className="text-[10.5px] font-semibold uppercase leading-tight tracking-[0.06em] text-[#475569]">
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {kpiCode ? (
            <span className="rounded border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#64748B]">
              {kpiCode}
            </span>
          ) : badgeText ? (
            <span className="rounded border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
              {badgeText}
            </span>
          ) : null}
          <span
            className={`flex h-6.5 w-6.5 items-center justify-center rounded-md border ${ICON_SURFACE_CLASSES[tone]}`}
          >
            {icon}
          </span>
        </div>
      </div>

      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="font-mono text-2xl font-extrabold tracking-tight text-[#111827] tabular-nums sm:text-[28px] sm:leading-none">
          {value}
        </span>
        {unit ? (
          <span className="text-xs font-medium text-[#64748B]">{unit}</span>
        ) : null}
      </div>

      {sparkGeometry ? (
        <div className="mt-2" aria-hidden="true">
          <svg
            viewBox="0 0 200 26"
            preserveAspectRatio="none"
            className="h-6 w-full"
          >
            <polygon
              points={sparkGeometry.areaPoints}
              fill={strokeColor}
              fillOpacity={0.1}
            />
            <polyline
              points={sparkGeometry.linePoints}
              fill="none"
              stroke={strokeColor}
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ) : null}

      <p className="mt-2 line-clamp-2 text-xs leading-snug text-[#64748B]">
        {context}
      </p>

      {footer ? (
        <div className="mt-auto pt-2.5">
          <div className="border-t border-[#F1F5F9] pt-2">{footer}</div>
        </div>
      ) : null}
    </InteractiveCard>
  );
}
