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

export type NavGroupId =
  | "control-center"
  | "traffic-intelligence"
  | "analytics"
  | "operations";

export interface NavGroupConfig {
  id: NavGroupId;
  label: string;
  items: readonly NavItemConfig[];
}

export const NAVIGATION_ITEMS: readonly NavItemConfig[] = [
  {
    id: "overview",
    label: "Overview",
    href: "/dashboard",
    status: "active",
    targetStage: "FE-01.1",
    description: "Operational traffic intelligence summary and control tower",
  },
  {
    id: "junction-monitoring",
    label: "Junctions",
    href: "/junctions",
    status: "active",
    targetStage: "FE-03",
    description: "Junction status table, severity indicators, and comparison",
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
    id: "traffic-analytics",
    label: "Historical Analytics",
    href: "/analytics",
    status: "active",
    targetStage: "Phase 5",
    description: "Historical volume trends, vehicle shares, and congestion analysis",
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

const NAV_ITEMS_BY_ID: Record<NavItemId, NavItemConfig> = Object.fromEntries(
  NAVIGATION_ITEMS.map((item) => [item.id, item])
) as Record<NavItemId, NavItemConfig>;

export const NAVIGATION_GROUPS: readonly NavGroupConfig[] = [
  {
    id: "control-center",
    label: "Control Center",
    items: [NAV_ITEMS_BY_ID["overview"]],
  },
  {
    id: "traffic-intelligence",
    label: "Traffic Intelligence",
    items: [
      NAV_ITEMS_BY_ID["junction-monitoring"],
      NAV_ITEMS_BY_ID["turning-patterns"],
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    items: [
      NAV_ITEMS_BY_ID["traffic-analytics"],
      NAV_ITEMS_BY_ID["forecasting"],
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [NAV_ITEMS_BY_ID["simulation"]],
  },
] as const;
