import { Badge, type BadgeTone } from "@/components/ui/Badge";
import type { CongestionLevel } from "@/types/traffic";

export function getCongestionMeta(level: CongestionLevel): {
  tone: BadgeTone;
  label: string;
  dotColor: string;
} {
  switch (level) {
    case "low":
      return { tone: "low", label: "Low", dotColor: "#16A34A" };
    case "moderate":
      return { tone: "moderate", label: "Moderate", dotColor: "#D97706" };
    case "high":
      return { tone: "high", label: "High", dotColor: "#DC2626" };
    case "severe":
      return { tone: "high", label: "Severe", dotColor: "#B91C1C" };
    default:
      return { tone: "neutral", label: "Unclassified", dotColor: "#94A3B8" };
  }
}

export function CongestionBadge({ level }: { level: CongestionLevel }) {
  const meta = getCongestionMeta(level);
  return (
    <Badge tone={meta.tone}>
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dotColor }}
      />
      <span>{meta.label}</span>
    </Badge>
  );
}
