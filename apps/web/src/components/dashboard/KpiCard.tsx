import type { ReactNode } from "react";
import { InteractiveCard } from "@/components/motion/MotionPrimitives";
import { Badge, type BadgeTone } from "@/components/ui/Badge";

interface KpiCardProps {
  label: string;
  value: string;
  unit: string;
  context: string;
  badgeText: string;
  tone?: BadgeTone;
  icon: ReactNode;
  footer?: ReactNode;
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

export function KpiCard({
  label,
  value,
  unit,
  context,
  badgeText,
  tone = "brand",
  icon,
  footer,
}: KpiCardProps) {
  return (
    <InteractiveCard className="h-full">
      <article className="relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-[#CBD5E1] hover:shadow-sm">
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-1 ${ACCENT_TOP_CLASSES[tone]}`}
        />

        <div>
          <div className="flex items-start justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${ICON_SURFACE_CLASSES[tone]}`}
              >
                {icon}
              </div>
              <h2 className="text-sm font-semibold text-[#111827]">{label}</h2>
            </div>
            <Badge tone={tone} className="shrink-0">
              {badgeText}
            </Badge>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-[#111827] tabular-nums">
              {value}
            </span>
            <span className="text-sm font-medium text-[#64748B]">{unit}</span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
            {context}
          </p>
        </div>

        {footer ? (
          <div className="mt-4 border-t border-[#E5E7EB] pt-3">{footer}</div>
        ) : null}
      </article>
    </InteractiveCard>
  );
}
