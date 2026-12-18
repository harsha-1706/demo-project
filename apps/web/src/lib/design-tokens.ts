/**
 * Concept B — Modern Corporate Mobility Design Tokens & Navigation Registry.
 */

export const TRAFFIC_PULSE_PALETTE = {
  brandOrange: "#FF6B00",
  brandOrangeDark: "#C2410C",
  brandOrangeSoft: "#FFF0E5",
  mainBackground: "#F5F6F8",
  surfaceBackground: "#FFFFFF",
  charcoalNav: "#171717",
  charcoalElevated: "#262626",
  charcoalBorder: "#2E2E2E",
  primaryText: "#111827",
  secondaryText: "#64748B",
  border: "#E5E7EB",
  lowCongestion: "#16A34A",
  moderateCongestion: "#D97706",
  highCongestion: "#DC2626",
  forecasting: "#7C3AED",
} as const;

export const MOTION_TIMING = {
  easeOut: [0.22, 1, 0.36, 1] as const,
  microSeconds: 0.18,
  buttonSeconds: 0.28,
  cardSeconds: 0.42,
  revealSeconds: 0.54,
  staggerSeconds: 0.07,
} as const;

export type NavItemId =
  | "overview"
  | "junction-monitoring"
  | "traffic-analytics"
  | "turning-patterns"
  | "forecasting"
  | "simulation";

export interface NavItemConfig {
  id: NavItemId;
  label: string;
  href: string | null;
  status: "active" | "upcoming";
  targetStage: string;
  description: string;
}

export const NAVIGATION_ITEMS: readonly NavItemConfig[] = [
  {
    id: "overview",
    label: "Overview",
    href: "/dashboard",
    status: "active",
    targetStage: "FE-01.1",
    description: "Operational traffic intelligence summary and module roadmap",
  },
  {
    id: "junction-monitoring",
    label: "Junction Monitoring",
    href: "/junctions",
    status: "active",
    targetStage: "FE-03",
    description: "Junction status table, severity indicators, and comparison",
  },
  {
    id: "traffic-analytics",
    label: "Traffic Analytics",
    href: "/analytics",
    status: "active",
    targetStage: "Phase 5",
    description: "Historical volume trends, vehicle shares, and congestion analysis",
  },
  {
    id: "turning-patterns",
    label: "Turning Patterns",
    href: "/turning-patterns",
    status: "active",
    targetStage: "FE-03",
    description: "Directional approach and turning movement distribution",
  },
  {
    id: "forecasting",
    label: "Forecasting",
    href: "/forecasting",
    status: "active",
    targetStage: "Phase 5",
    description: "Observed vs. short-term predicted traffic horizon",
  },
  {
    id: "simulation",
    label: "Simulation",
    href: "/simulation",
    status: "active",
    targetStage: "Phase 5",
    description: "Scenario controls and synthetic traffic generation",
  },
] as const;
