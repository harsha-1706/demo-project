"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  FlaskConical,
  GitFork,
  Layers,
  LayoutDashboard,
  MapPin,
  Menu,
  Play,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Waypoints,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { BrandLogo, BrandWordmark } from "@/components/brand/BrandLogo";
import {
  InteractiveCard,
  RevealSection,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { PulseButton } from "@/components/ui/PulseButton";
import { fetchAnalyticsOverview, fetchForecastComparison } from "@/lib/api-client";
import type { ForecastComparisonDto, OverviewAnalyticsDto } from "@/types/api";

interface CapabilityItem {
  id: string;
  title: string;
  description: string;
  href: string;
  tag: string;
  icon: ComponentType<{ className?: string }>;
}

const CAPABILITIES: readonly CapabilityItem[] = [
  {
    id: "overview",
    title: "Traffic Overview",
    description:
      "Corridor-wide observed volumes, PCU totals, congestion severity summaries, and cross-endpoint reconciliation across monitored junctions.",
    href: "/dashboard",
    tag: "KPI Hub",
    icon: LayoutDashboard,
  },
  {
    id: "junctions",
    title: "Junction Monitoring",
    description:
      "Inspect lane counts, hourly PCU capacity utilization, congestion classifications, and detailed node profiles across 10 demo junctions.",
    href: "/junctions",
    tag: "Node View",
    icon: MapPin,
  },
  {
    id: "analytics",
    title: "Historical Traffic Analytics",
    description:
      "Analyze 15-minute, 30-minute, hourly, and daily trends with custom IST date ranges, peak-hour breakdowns, heatmaps, and period comparisons.",
    href: "/analytics",
    tag: "Time Series",
    icon: BarChart3,
  },
  {
    id: "vehicle-classes",
    title: "Vehicle Category Distribution",
    description:
      "Quantify fleet composition and PCU contribution across Cars, Two-wheelers, Three-wheelers, Buses, LCVs, Trucks, and Bicycles.",
    href: "/analytics",
    tag: "7 Classes",
    icon: Layers,
  },
  {
    id: "turning",
    title: "Turning Movement Analysis",
    description:
      "Compare Left, Straight, and Right approach volumes at individual intersections with interactive directional flow schematics.",
    href: "/turning-patterns",
    tag: "Directional",
    icon: GitFork,
  },
  {
    id: "forecasting",
    title: "Traffic Forecasting",
    description:
      "Generate transparent 15 to 120-minute statistical baseline forecasts with confidence bounds and observed-vs-predicted MAE/RMSE metrics.",
    href: "/forecasting",
    tag: "15–120m Horizon",
    icon: TrendingUp,
  },
  {
    id: "simulation",
    title: "Simulation Playback",
    description:
      "Run synthetic demand batches with PostgreSQL duplicate-window guards and step through stored 15-minute intervals at 1x, 2x, or 4x speed.",
    href: "/simulation",
    tag: "Read-Only Replay",
    icon: Play,
  },
];

interface WorkflowStage {
  step: string;
  title: string;
  description: string;
  detail: string;
  icon: ComponentType<{ className?: string }>;
}

const WORKFLOW_STAGES: readonly WorkflowStage[] = [
  {
    step: "01",
    title: "Traffic Observations & Structured Data",
    description:
      "Synthetic junction-level intervals capture 7 vehicle categories, PCU weights, speeds, and directional movements inside normalized Supabase tables.",
    detail: "UTC ISO-8601 intervals · 15-min granularity · Simulated provenance",
    icon: Database,
  },
  {
    step: "02",
    title: "Backend Analytics & Aggregation",
    description:
      "Express.js services aggregate PostgreSQL records by junction, vehicle class, turning split, and congestion tier via modular RPC queries.",
    detail: "18 documented REST endpoints · Strict validation & error codes",
    icon: Server,
  },
  {
    step: "03",
    title: "Forecast Generation",
    description:
      "Weighted recent observations and matching time-of-day factors compute short-term predictions and confidence bounds in a separate table.",
    detail: "Observed & predicted series never mixed · Backtest MAE/RMSE",
    icon: Activity,
  },
  {
    step: "04",
    title: "Visual Dashboards & Decision Support",
    description:
      "Interactive Next.js dashboards render reconciled KPIs, charts, heatmaps, and scenario playback in IST for urban mobility planners.",
    detail: "6 interactive modules · Responsive 390px–1920px UI",
    icon: Compass,
  },
];

interface TechCard {
  name: string;
  role: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

const TECH_STACK: readonly TechCard[] = [
  {
    name: "Next.js 16 & TypeScript",
    role: "Frontend App Router",
    description:
      "Strictly typed client modules, Tailwind CSS v4 tokens, Recharts data visualizations, and accessible responsive shell.",
    icon: LayoutDashboard,
  },
  {
    name: "Node.js & Express.js",
    role: "REST API Layer",
    description:
      "Modular routes, controllers, services, and repositories with Helmet security headers, CORS policy controls, and 63 automated tests.",
    icon: Server,
  },
  {
    name: "OpenAPI 3.1 REST Contracts",
    role: "Integration Standard",
    description:
      "Uniform JSON success/error envelopes, explicit UUID/timestamp validation, and Postman collection parity across all endpoints.",
    icon: Waypoints,
  },
  {
    name: "Supabase PostgreSQL",
    role: "Relational Data Store",
    description:
      "Seven-table relational schema with Row Level Security, transactional RPC batch inserts, and server-side credential isolation.",
    icon: Database,
  },
  {
    name: "Analytics & Forecasting Engine",
    role: "Statistical Baseline",
    description:
      "Deterministic synthetic corridor demand generator, multi-interval SQL aggregations, and statistical short-term prediction engine.",
    icon: Cpu,
  },
];

const IMPACT_POINTS = [
  {
    title: "Intersection Capacity & Signal Planning",
    description:
      "Identify which junctions approach PCU saturation during morning and evening peak hours before bottlenecks propagate along connected corridors.",
  },
  {
    title: "Mixed-Fleet Congestion Awareness",
    description:
      "Measure how two-wheelers, three-wheelers, buses, cars, heavy trucks, and bicycles contribute disproportionately to road occupancy via PCU weighting.",
  },
  {
    title: "Evidence-Based Corridor Decisions",
    description:
      "Evaluate turning movement imbalances and compare short-term statistical baselines against simulated intervals before piloting policy or lane changes.",
  },
] as const;

interface LiveSnapshotState {
  status: "loading" | "live" | "offline";
  overview: OverviewAnalyticsDto | null;
  comparison: ForecastComparisonDto | null;
}

export function LandingPageView() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<LiveSnapshotState>({
    status: "loading",
    overview: null,
    comparison: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAnalyticsOverview(undefined, controller.signal),
      fetchForecastComparison({ limit: 200 }, controller.signal),
    ])
      .then(([ovRes, cmpRes]) => {
        if (!controller.signal.aborted) {
          setSnapshot({
            status: "live",
            overview: ovRes.data,
            comparison: cmpRes.data,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSnapshot({
            status: "offline",
            overview: null,
            comparison: null,
          });
        }
      });
    return () => controller.abort();
  }, []);

  const liveJunctions = snapshot.overview?.totalJunctions;
  const liveObservations = snapshot.overview?.totalObservations;
  const liveVehicles = snapshot.overview?.totalVehicles;
  const liveCongestionIdx = snapshot.overview?.averageCongestionIndex;
  const liveMae = snapshot.comparison?.evaluation.vehicleMetrics.mae;

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#111827]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#2E2E2E] bg-[#171717]/95 text-white backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
          >
            <BrandLogo className="h-9 w-9 shrink-0" />
            <BrandWordmark
              tone="dark"
              subtitle="Mobility Intelligence Demo"
            />
          </Link>

          <nav
            aria-label="Landing page sections"
            className="hidden items-center gap-7 text-sm font-medium text-[#CBD5E1] md:flex"
          >
            <a
              href="#capabilities"
              className="transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              How It Works
            </a>
            <a
              href="#architecture"
              className="transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              Technology
            </a>
            <a
              href="#impact"
              className="transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              Impact
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <PulseButton
              href="/dashboard"
              variant="primary"
              className="hidden sm:inline-flex"
            >
              Explore Dashboard
            </PulseButton>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#2E2E2E] bg-[#262626] text-white hover:border-[#FF6B00] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className="border-t border-[#2E2E2E] bg-[#171717] px-4 py-4 md:hidden">
            <nav
              aria-label="Mobile landing navigation"
              className="flex flex-col gap-3 text-sm font-medium text-[#CBD5E1]"
            >
              <a
                href="#capabilities"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-[#262626] hover:text-white"
              >
                Capabilities
              </a>
              <a
                href="#workflow"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-[#262626] hover:text-white"
              >
                How It Works
              </a>
              <a
                href="#architecture"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-[#262626] hover:text-white"
              >
                Technology
              </a>
              <a
                href="#impact"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-[#262626] hover:text-white"
              >
                Impact
              </a>
              <PulseButton
                href="/dashboard"
                variant="primary"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 w-full"
              >
                Explore Dashboard
              </PulseButton>
            </nav>
          </div>
        ) : null}
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#2E2E2E] bg-[#171717] text-white">
          {/* Subtle architectural grid lines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#262626_1px,transparent_1px),linear-gradient(to_bottom,#262626_1px,transparent_1px)] bg-[size:56px_56px] opacity-35"
          />

          <div className="relative mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-22">
            <div className="lg:col-span-6">
              <RevealSection>
                <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#2E2E2E] bg-[#222222] px-3 py-1 text-xs font-medium text-[#E2E8F0]">
                  <span className="h-2 w-2 rounded-full bg-[#FF6B00]" />
                  <span>TrafficPulse &middot; Mobility Tech Demo</span>
                  <span className="text-[#94A3B8]">|</span>
                  <span className="text-[#CBD5E1]">
                    Team TRINETRA-X &middot; YUGMORA &apos;26
                  </span>
                </div>

                <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
                  Understand Urban Traffic.{" "}
                  <span className="text-[#FF6B00]">Anticipate Congestion.</span>
                </h1>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
                  TrafficPulse is a corridor-level mobility analytics and
                  short-term forecasting platform built to inspect junction
                  volumes, seven-class fleet splits, directional turning ratios,
                  congestion thresholds, and statistical baseline forecasts.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <PulseButton href="/dashboard" variant="primary">
                    Explore Dashboard
                  </PulseButton>

                  <a
                    href="#capabilities"
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#3F3F46] bg-[#262626] px-4 py-2 text-sm font-medium text-white transition-colors hover:border-[#FF6B00] hover:bg-[#2E2E2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                  >
                    <span>Explore Features</span>
                    <ArrowDownRight className="h-4 w-4 text-[#FF6B00]" aria-hidden="true" />
                  </a>
                </div>

                <div className="mt-8 flex items-start gap-2.5 rounded-lg border border-[#2E2E2E] bg-[#1F1F23] p-3.5 text-xs leading-relaxed text-[#94A3B8]">
                  <FlaskConical
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B00]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold text-[#E2E8F0]">
                      Honest Data Notice:
                    </strong>{" "}
                    Powered by structured synthetic traffic observations and a
                    statistical baseline forecasting model inspired by the
                    Bengaluru Mobility Challenge 2024 — not live CCTV or
                    validated real-world authority feeds.
                  </span>
                </div>
              </RevealSection>
            </div>

            {/* Product Dashboard Preview Card */}
            <div className="lg:col-span-6">
              <RevealSection delay={0.12}>
                <div className="rounded-2xl border border-[#2E2E2E] bg-[#1F2024] p-5 shadow-2xl">
                  {/* Mock Window Top Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E2E] pb-3.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                      <span className="ml-2 font-mono text-xs text-[#94A3B8]">
                        /dashboard &middot; Express REST Preview
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        snapshot.status === "live"
                          ? "border-[#16A34A]/40 bg-[#16A34A]/15 text-[#4ADE80]"
                          : "border-[#FF6B00]/40 bg-[#FF6B00]/15 text-[#FDBA74]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          snapshot.status === "live"
                            ? "bg-[#4ADE80]"
                            : "bg-[#FF6B00]"
                        }`}
                      />
                      {snapshot.status === "live"
                        ? "Live Backend Connected"
                        : snapshot.status === "loading"
                          ? "Checking API..."
                          : "Static Preview (Start API for Live Data)"}
                    </span>
                  </div>

                  {/* Preview KPI Row */}
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#2E2E2E] bg-[#171717] p-3.5">
                      <div className="text-[11px] font-medium text-[#94A3B8]">
                        Simulated Vehicles
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                        {liveVehicles !== undefined
                          ? liveVehicles.toLocaleString("en-US")
                          : "—"}
                      </div>
                      <div className="mt-1 text-[11px] text-[#FF6B00]">
                        {liveObservations !== undefined
                          ? `${liveObservations.toLocaleString("en-US")} intervals`
                          : "7 vehicle classes"}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#2E2E2E] bg-[#171717] p-3.5">
                      <div className="text-[11px] font-medium text-[#94A3B8]">
                        Avg Congestion Index
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                        {liveCongestionIdx !== null && liveCongestionIdx !== undefined
                          ? liveCongestionIdx.toFixed(2)
                          : "—"}
                      </div>
                      <div className="mt-1 text-[11px] text-[#FBBF24]">
                        {liveJunctions !== undefined
                          ? `${liveJunctions} active junctions`
                          : "Capacity-weighted PCU"}
                      </div>
                    </div>

                    <div className="col-span-2 rounded-xl border border-[#2E2E2E] bg-[#171717] p-3.5 sm:col-span-1">
                      <div className="text-[11px] font-medium text-[#94A3B8]">
                        Baseline Forecast MAE
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold text-[#C4B5FD] tabular-nums">
                        {liveMae !== null && liveMae !== undefined
                          ? liveMae.toFixed(1)
                          : "—"}
                      </div>
                      <div className="mt-1 text-[11px] text-[#A78BFA]">
                        Statistical horizon
                      </div>
                    </div>
                  </div>

                  {/* Schematic Observed vs Predicted SVG Preview */}
                  <div className="mt-4 rounded-xl border border-[#2E2E2E] bg-[#171717] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        Corridor Demand Curve &amp; Short-Term Forecast
                      </span>
                      <div className="flex items-center gap-3 text-[11px] text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-3 rounded-xs bg-[#FF6B00]" />
                          Observed (Simulated)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-3 border-t-2 border-dashed border-[#A78BFA]" />
                          Predicted
                        </span>
                      </div>
                    </div>

                    <svg
                      viewBox="0 0 460 130"
                      className="mt-3 h-32 w-full"
                      role="img"
                      aria-label="Schematic preview comparing simulated observed traffic demand curve with dashed short-term predicted horizon"
                    >
                      <defs>
                        <linearGradient id="heroCurveFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FF6B00" stopOpacity="0.28" />
                          <stop offset="100%" stopColor="#FF6B00" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <line x1="0" y1="30" x2="460" y2="30" stroke="#262626" strokeDasharray="4 4" />
                      <line x1="0" y1="70" x2="460" y2="70" stroke="#262626" strokeDasharray="4 4" />
                      <line x1="0" y1="110" x2="460" y2="110" stroke="#262626" />
                      <path
                        d="M12,102 C48,96 76,58 112,44 C146,31 174,56 212,68 C248,79 278,34 316,28 L316,110 L12,110 Z"
                        fill="url(#heroCurveFill)"
                      />
                      <path
                        d="M12,102 C48,96 76,58 112,44 C146,31 174,56 212,68 C248,79 278,34 316,28"
                        fill="none"
                        stroke="#FF6B00"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M316,28 C348,24 382,38 446,52"
                        fill="none"
                        stroke="#A78BFA"
                        strokeWidth="2.5"
                        strokeDasharray="6 5"
                        strokeLinecap="round"
                      />
                      <circle cx="316" cy="28" r="4" fill="#FFFFFF" stroke="#FF6B00" strokeWidth="2" />
                      <circle cx="446" cy="52" r="4" fill="#A78BFA" />
                    </svg>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#2E2E2E] pt-2.5 text-[11px] text-[#94A3B8]">
                      <span>Quick jump to interactive dashboard modules:</span>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href="/junctions"
                          className="font-medium text-white underline-offset-2 hover:text-[#FF6B00] hover:underline"
                        >
                          Junctions
                        </Link>
                        <Link
                          href="/analytics"
                          className="font-medium text-white underline-offset-2 hover:text-[#FF6B00] hover:underline"
                        >
                          Analytics
                        </Link>
                        <Link
                          href="/forecasting"
                          className="font-medium text-white underline-offset-2 hover:text-[#A78BFA] hover:underline"
                        >
                          Forecasting
                        </Link>
                        <Link
                          href="/simulation"
                          className="font-medium text-white underline-offset-2 hover:text-[#FF6B00] hover:underline"
                        >
                          Simulation
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </RevealSection>
            </div>
          </div>
        </section>

        {/* Platform Capabilities Section */}
        <section
          id="capabilities"
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        >
          <ScrollReveal>
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <Badge tone="brand">Platform Capabilities</Badge>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
                  Seven Integrated Modules for Corridor Mobility Intelligence
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#64748B]">
                  Every capability connects directly to the verified Express.js REST
                  API and Supabase PostgreSQL schema — zero mock dead-ends.
                </p>
              </div>
              <PulseButton href="/dashboard" variant="secondary">
                Open Workspace
              </PulseButton>
            </div>
          </ScrollReveal>

          <StaggerGroup className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <StaggerItem key={cap.id}>
                  <InteractiveCard className="h-full">
                    <Link
                      href={cap.href}
                      className="group flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs transition-colors hover:border-[#FF6B00]/60 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#FED7AA] bg-[#FFF0E5] text-[#C2410C]">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <Badge tone="neutral">{cap.tag}</Badge>
                        </div>
                        <h3 className="mt-4 text-base font-semibold text-[#111827] group-hover:text-[#C2410C]">
                          {cap.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                          {cap.description}
                        </p>
                      </div>

                      <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C]">
                        <span>Open module</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  </InteractiveCard>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        </section>

        {/* How It Works Section */}
        <section
          id="workflow"
          className="border-y border-[#E5E7EB] bg-white py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal>
              <div className="max-w-2xl">
                <Badge tone="neutral">Data &amp; Analytics Pipeline</Badge>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
                  How TrafficPulse Transforms Observations into Forecasts
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                  A transparent end-to-end architecture separating stored
                  simulated observations from predicted traffic horizons.
                </p>
              </div>
            </ScrollReveal>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              {WORKFLOW_STAGES.map((stage) => {
                const Icon = stage.icon;
                return (
                  <ScrollReveal key={stage.step}>
                    <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold tracking-wider text-[#C2410C]">
                            STEP {stage.step}
                          </span>
                          <Icon
                            className="h-4 w-4 text-[#64748B]"
                            aria-hidden="true"
                          />
                        </div>
                        <h3 className="mt-3 text-base font-semibold text-[#111827]">
                          {stage.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                          {stage.description}
                        </p>
                      </div>
                      <div className="mt-4 border-t border-[#E5E7EB] pt-3 font-mono text-[11px] text-[#64748B]">
                        {stage.detail}
                      </div>
                    </div>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* Technology Stack Section */}
        <section
          id="architecture"
          className="bg-[#171717] py-16 text-white lg:py-20"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal>
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                <div>
                  <span className="inline-flex items-center rounded-md border border-[#FF6B00]/40 bg-[#FF6B00]/15 px-2.5 py-1 text-xs font-medium text-[#FF6B00]">
                    System Architecture
                  </span>
                  <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    Built on a Production-Structured Full-Stack Foundation
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#94A3B8]">
                    Strict separation of concerns across database migrations, Express
                    repositories, OpenAPI documentation, and TypeScript UI routes.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#2E2E2E] bg-[#222222] px-3 py-2 text-xs text-[#CBD5E1]">
                  <ShieldCheck className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />
                  <span>Server-side DB keys isolated from browser</span>
                </div>
              </div>
            </ScrollReveal>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {TECH_STACK.map((tech) => {
                const Icon = tech.icon;
                return (
                  <div
                    key={tech.name}
                    className="flex flex-col justify-between rounded-xl border border-[#2E2E2E] bg-[#202022] p-5"
                  >
                    <div>
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3A3A3A] bg-[#262626] text-[#FF6B00]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="mt-3 font-mono text-[11px] font-medium text-[#FF6B00]">
                        {tech.role}
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-white">
                        {tech.name}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                        {tech.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Mobility Impact & Data Integrity Section */}
        <section
          id="impact"
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <Badge tone="forecast">Urban Mobility Impact</Badge>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
                Designed for Clear Congestion Awareness and Planning Decisions
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                TrafficPulse translates raw interval vehicle counts into
                comparable PCU utilization ratios, peak-hour profiles, and
                directional turning diagnostics that help planners inspect where
                and when bottlenecks emerge.
              </p>

              <div className="mt-6 space-y-4">
                {IMPACT_POINTS.map((point) => (
                  <div
                    key={point.title}
                    className="flex items-start gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="text-sm font-semibold text-[#111827]">
                        {point.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                        {point.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-4 w-4 text-[#C2410C]"
                  aria-hidden="true"
                />
                <h3 className="text-base font-semibold text-[#111827]">
                  Scope &amp; Scientific Honesty
                </h3>
              </div>

              <ul className="mt-4 space-y-3 text-xs leading-relaxed text-[#475569]">
                <li className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <strong className="text-[#111827]">
                    Synthetic Demo Traffic:
                  </strong>{" "}
                  Current datasets are generated by the TrafficPulse scenario
                  engine in PostgreSQL (<code className="font-mono">is_simulated = true</code>)
                  for demonstration and schema verification.
                </li>
                <li className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <strong className="text-[#111827]">
                    No CCTV / Computer Vision Claim:
                  </strong>{" "}
                  TrafficPulse does not claim live camera feeds or field
                  Bengaluru traffic authority accuracy in this phase.
                </li>
                <li className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <strong className="text-[#111827]">
                    Statistical Baseline Forecasts:
                  </strong>{" "}
                  Short-term predictions use recent weighted averages and
                  time-of-day curves labeled{" "}
                  <code className="font-mono">is_predicted = true</code>, kept
                  strictly separate from historical observations.
                </li>
              </ul>

              <div className="mt-6 flex flex-wrap gap-3">
                <PulseButton href="/dashboard" variant="primary" className="w-full sm:w-auto">
                  Explore Live Dashboard
                </PulseButton>
                <PulseButton href="/forecasting" variant="outline" className="w-full sm:w-auto">
                  Inspect Forecasting
                </PulseButton>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#2E2E2E] bg-[#171717] text-[#CBD5E1]">
        <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-3">
                <BrandLogo className="h-9 w-9 shrink-0" />
                <BrandWordmark
                  tone="dark"
                  subtitle="Urban Mobility Analytics & Forecasting"
                />
              </div>
              <p className="mt-3 max-w-sm text-xs leading-relaxed text-[#CBD5E1]">
                Independent Mobility Tech demo inspired by the Bengaluru
                Mobility Challenge 2024. Built with simulated traffic observations
                and transparent statistical forecasting.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-md border border-[#2E2E2E] bg-[#222222] px-3 py-1.5 text-xs font-medium text-white">
                <span>Team TRINETRA-X</span>
                <span className="text-[#94A3B8]">&middot;</span>
                <span className="text-[#FF6B00]">YUGMORA 2026</span>
              </div>
            </div>

            <div className="md:col-span-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#CBD5E1]">
                Overview Sections
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <a href="#capabilities" className="hover:text-white">
                    Platform Capabilities
                  </a>
                </li>
                <li>
                  <a href="#workflow" className="hover:text-white">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#architecture" className="hover:text-white">
                    Technology Stack
                  </a>
                </li>
                <li>
                  <a href="#impact" className="hover:text-white">
                    Mobility Impact
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#CBD5E1]">
                Dashboard Modules
              </h3>
              <ul className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <li>
                  <Link href="/dashboard" className="hover:text-[#FF6B00]">
                    Overview
                  </Link>
                </li>
                <li>
                  <Link href="/junctions" className="hover:text-[#FF6B00]">
                    Junction Monitoring
                  </Link>
                </li>
                <li>
                  <Link href="/analytics" className="hover:text-[#FF6B00]">
                    Traffic Analytics
                  </Link>
                </li>
                <li>
                  <Link href="/turning-patterns" className="hover:text-[#FF6B00]">
                    Turning Patterns
                  </Link>
                </li>
                <li>
                  <Link href="/forecasting" className="hover:text-[#A78BFA]">
                    Forecasting
                  </Link>
                </li>
                <li>
                  <Link href="/simulation" className="hover:text-[#FF6B00]">
                    Simulation
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col justify-between gap-2 border-t border-[#2E2E2E] pt-6 text-xs text-[#94A3B8] sm:flex-row sm:items-center">
            <span>TrafficPulse Mobility Analytics Demo &middot; Simulated Dataset</span>
            <span>Team TRINETRA-X &middot; YUGMORA 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
