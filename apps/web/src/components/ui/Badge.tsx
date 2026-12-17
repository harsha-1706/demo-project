import type { ReactNode } from "react";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "low"
  | "moderate"
  | "high"
  | "forecast";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-[#E5E7EB] bg-[#F5F6F8] text-[#475569]",
  brand: "border-[#FED7AA] bg-[#FFF0E5] text-[#C2410C]",
  low: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  moderate: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  high: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  forecast: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]",
};

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
