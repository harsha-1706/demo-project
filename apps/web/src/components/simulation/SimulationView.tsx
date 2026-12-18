"use client";

import {
  AlertCircle,
  BarChart2,
  Car,
  CheckCircle2,
  Database,
  Gauge,
  Info,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import {
  CorridorLeafletMap,
  type MapJunctionNode,
} from "@/components/maps/CorridorLeafletMap";
import {
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import { PulseButton } from "@/components/ui/PulseButton";
import {
  fetchAnalyticsOverview,
  fetchJunctions,
  fetchSimulationScenarios,
  fetchTrafficTrends,
  generateSimulation,
  isApiClientError,
} from "@/lib/api-client";
import {
  CATEGORY_VISUAL_META,
  classifyCongestionLevel,
  formatIstRange,
  formatIstTime,
} from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  ApiTrafficTrendBucket,
  JunctionDto,
  OverviewAnalyticsDto,
  SimulationGenerateResponse,
  SimulationScenarioDto,
} from "@/types/api";
import type { VehicleCategoryCode } from "@/types/traffic";

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface LoadedSimulationState {
  scenarios: SimulationScenarioDto[];
  junctions: JunctionDto[];
  overview: OverviewAnalyticsDto;
}

export function SimulationView() {
  const isClient = useIsClient();
  const { data: state, error, isLoading, reload } =
    useApiResource<LoadedSimulationState>("simulation-page", async (signal) => {
      const [scenariosRes, junctionsRes, overviewRes] = await Promise.all([
        fetchSimulationScenarios(signal),
        fetchJunctions(signal),
        fetchAnalyticsOverview(undefined, signal),
      ]);
      return {
        scenarios: scenariosRes.data,
        junctions: junctionsRes.data,
        overview: overviewRes.data,
      };
    });

  const [scenarioId, setScenarioId] = useState<string>("");
  const [targetJunctionId, setTargetJunctionId] = useState<string>("all");
  const [startTimestamp, setStartTimestamp] = useState<string>("");
  const [intervalCount, setIntervalCount] = useState<number>(4);
  const [isGenerating, setIsGenerating] = useState(false);
  const [receipt, setReceipt] = useState<SimulationGenerateResponse | null>(null);
  const [formNotice, setFormNotice] = useState<{
    tone: "amber" | "red";
    code: string;
    message: string;
  } | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(1);
  const [playbackIndex, setPlaybackIndex] = useState(0);

  const playbackKey = state
    ? `sim-playback|${targetJunctionId}|${state.overview.totalObservations}`
    : "sim-playback|idle";
  const { data: playbackBucketsRaw, error: playbackError } = useApiResource<
    ApiTrafficTrendBucket[]
  >(playbackKey, async (signal) => {
    if (!state || state.overview.totalObservations === 0) return [];
    const res = await fetchTrafficTrends(
      {
        junctionId: targetJunctionId !== "all" ? targetJunctionId : undefined,
        intervalMinutes: 15,
        limit: 96,
      },
      signal
    );
    return res.data.buckets.slice(-48);
  });

  const playbackBuckets = playbackBucketsRaw ?? [];
  const clampedPlaybackIndex =
    playbackBuckets.length > 0
      ? Math.min(playbackIndex, playbackBuckets.length - 1)
      : 0;

  useEffect(() => {
    if (!isPlaying || playbackBuckets.length <= 1) return;
    if (clampedPlaybackIndex >= playbackBuckets.length - 1) {
      const pauseTimer = window.setTimeout(() => setIsPlaying(false), 0);
      return () => window.clearTimeout(pauseTimer);
    }
    const timer = window.setTimeout(() => {
      setPlaybackIndex((prev) =>
        Math.min(playbackBuckets.length - 1, prev + 1)
      );
    }, Math.round(1100 / playbackSpeed));
    return () => window.clearTimeout(timer);
  }, [isPlaying, playbackSpeed, clampedPlaybackIndex, playbackBuckets.length]);

  const handleTogglePlay = () => {
    if (playbackBuckets.length <= 1) return;
    if (!isPlaying && clampedPlaybackIndex >= playbackBuckets.length - 1) {
      setPlaybackIndex(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleResetPlayback = () => {
    setIsPlaying(false);
    setPlaybackIndex(0);
  };

  const resolvedScenarioId =
    scenarioId ||
    state?.scenarios.find((s) => s.isDefault)?.id ||
    state?.scenarios[0]?.id ||
    "";
  const resolvedStartTimestamp =
    startTimestamp ||
    state?.overview.datasetRange.end ||
    "2026-12-18T00:00:00.000Z";

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setReceipt(null);
    setFormNotice(null);
    setIsGenerating(true);

    try {
      const selectedScenario =
        state?.scenarios.find((s) => s.id === resolvedScenarioId) ??
        state?.scenarios[0];
      const res = await generateSimulation({
        ...(resolvedScenarioId ? { scenarioId: resolvedScenarioId } : {}),
        ...(targetJunctionId !== "all"
          ? { junctionIds: [targetJunctionId] }
          : {}),
        startTimestamp: resolvedStartTimestamp.trim(),
        intervalCount,
        ...(selectedScenario
          ? { intervalMinutes: selectedScenario.intervalMinutes }
          : {}),
      });
      setReceipt(res.data);
      setStartTimestamp(res.data.windowEnd);
      reload();
    } catch (err) {
      if (isApiClientError(err)) {
        setFormNotice({
          tone: err.status === 409 ? "amber" : "red",
          code: err.code,
          message:
            err.status === 409
              ? "Observations already exist for one or more junctions inside this UTC time window. Duplicate interval protection prevented redundant rows."
              : err.message,
        });
      } else {
        setFormNotice({
          tone: "red",
          code: "UNEXPECTED_ERROR",
          message: "Failed to run traffic simulation batch.",
        });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  if (isLoading && !state) {
    return (
      <div className="space-y-6">
        <AnalyticsLoadingState heightClass="h-[110px]" />
        <AnalyticsLoadingState heightClass="h-[260px]" />
      </div>
    );
  }

  if (error && !state) {
    return (
      <AnalyticsErrorState
        code={error.code}
        message={error.message}
        onRetry={reload}
      />
    );
  }

  if (!state) return null;

  const { scenarios, junctions, overview } = state;
  const activeScenario =
    scenarios.find((s) => s.id === resolvedScenarioId) ?? scenarios[0] ?? null;
  const effectiveJunctionCount =
    targetJunctionId === "all" ? junctions.length : 1;
  const plannedObservations = effectiveJunctionCount * intervalCount;

  return (
    <div className="space-y-6">
      {/* Provenance Banner */}
      <section className="flex flex-col gap-3 rounded-xl border border-[#FED7AA] bg-[#FFF0E5] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FED7AA] bg-white">
            <Info className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#111827]">
                Controlled Synthetic Traffic Simulation Engine
              </span>
              <Badge tone="brand">Explicit Manual Trigger Only</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#7C2D12]">
              Every generated observation row is explicitly tagged{" "}
              <code className="font-mono">is_simulated = true</code> and linked to
              its generating scenario in PostgreSQL. Simulation never auto-runs on
              page load.
            </p>
          </div>
        </div>

        <PulseButton variant="outline" showArrow={false} onClick={reload}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh Live Stats</span>
        </PulseButton>
      </section>

      {/* Live Database Overview Snapshot */}
      <StaggerGroup className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 01"
            label="Active Scenarios"
            value={String(scenarios.length)}
            unit="configured"
            context="Loaded from simulation_scenarios table"
            tone="neutral"
            icon={
              <Database className="h-3.5 w-3.5 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 02"
            label="Stored Observations"
            value={overview.totalObservations.toLocaleString("en-US")}
            unit="records"
            context={`${formatIstRange(
              overview.datasetRange.start,
              overview.datasetRange.end
            )}`}
            tone="brand"
            icon={
              <BarChart2 className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 03"
            label="Total Vehicles Stored"
            value={overview.totalVehicles.toLocaleString("en-US")}
            unit="vehicles"
            context={`PCU: ${overview.totalPcu.toLocaleString("en-US", {
              maximumFractionDigits: 1,
            })}`}
            tone="brand"
            icon={<Car className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />}
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 04"
            label="Active Corridor Nodes"
            value={String(junctions.length)}
            unit="nodes"
            context={`${overview.observedJunctionCount} with simulated records`}
            tone="neutral"
            icon={
              <MapPin className="h-3.5 w-3.5 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {/* Geographic Target Scope Map */}
      <ScrollReveal>
        <section
          aria-label="Simulation corridor scope map"
          className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Corridor Scenario Context Map
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Select any Bengaluru node to scope simulation generation or inspect stored 15-min interval playback.
              </p>
            </div>
            {targetJunctionId !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setPlaybackIndex(0);
                  setTargetJunctionId("all");
                }}
                className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#111827] hover:border-[#FF6B00] hover:text-[#C2410C]"
              >
                Scope: All Nodes
              </button>
            ) : null}
          </div>

          <CorridorLeafletMap
            nodes={junctions.map((j): MapJunctionNode => {
              const activeStep =
                playbackBuckets.length > 0
                  ? playbackBuckets[clampedPlaybackIndex]
                  : null;
              const isSelectedTarget = targetJunctionId === j.id;
              return {
                id: j.id,
                code: j.code,
                name: j.name,
                corridor: j.corridor ?? "Demo Corridor",
                latitude: j.latitude,
                longitude: j.longitude,
                primaryMetricLabel: isSelectedTarget && activeStep
                  ? "Step Interval"
                  : "Corridor Scope",
                primaryMetricValue:
                  isSelectedTarget && activeStep
                    ? `${activeStep.totalVehicles.toLocaleString("en-US")} veh`
                    : `${j.laneCount ?? 4} lanes`,
                congestionLevel:
                  isSelectedTarget && activeStep
                    ? classifyCongestionLevel(activeStep.averageCongestionIndex)
                    : null,
              };
            })}
            selectedJunctionId={
              targetJunctionId !== "all" ? targetJunctionId : null
            }
            onSelectJunction={(jId) => {
              setIsPlaying(false);
              setPlaybackIndex(0);
              setTargetJunctionId((prev) => (prev === jId ? "all" : jId));
            }}
            heightClass="h-[260px]"
            modeLabel="Scenario Target Map · No Invented Vehicle Trajectories"
          />
        </section>
      </ScrollReveal>

      {/* Scenarios + Generation Form */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111827]">
              Simulation Scenarios
            </h2>
            <Badge tone="neutral">{scenarios.length} active</Badge>
          </div>

          {scenarios.length === 0 ? (
            <AnalyticsEmptyState
              title="No simulation scenarios found"
              description="Initialize a simulation scenario in Supabase first."
            />
          ) : (
            <div className="space-y-3">
              {scenarios.map((sc) => (
                <div
                  key={sc.id}
                  className={`rounded-lg border p-3.5 text-xs ${
                    sc.id === activeScenario?.id
                      ? "border-[#FF6B00] bg-[#FFF0E5]/40"
                      : "border-[#E5E7EB] bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111827]">
                      {sc.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {sc.isDefault ? (
                        <Badge tone="brand">Default</Badge>
                      ) : null}
                      <Badge tone="neutral">{sc.intervalMinutes}m step</Badge>
                    </div>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                    {sc.code} &middot; {sc.scenarioType}
                  </div>
                  {sc.description ? (
                    <p className="mt-2 leading-relaxed text-[#475569]">
                      {sc.description}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleGenerate}
          className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Generate Simulation Batch
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Calls <code className="font-mono">POST /api/v1/simulation/generate</code>{" "}
                with atomic PostgreSQL RPC insertion
              </p>
            </div>
            <Badge tone="brand">
              {plannedObservations} obs queued (max 960)
            </Badge>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sim-scenario"
                className="text-xs font-semibold text-[#111827]"
              >
                Scenario
              </label>
              <select
                id="sim-scenario"
                value={resolvedScenarioId}
                onChange={(e) => setScenarioId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827]"
              >
                {scenarios.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name} ({sc.intervalMinutes}m)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sim-junction"
                className="text-xs font-semibold text-[#111827]"
              >
                Target Junctions
              </label>
              <select
                id="sim-junction"
                value={targetJunctionId}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlaybackIndex(0);
                  setTargetJunctionId(e.target.value);
                }}
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827]"
              >
                <option value="all">
                  All Active Junctions ({junctions.length})
                </option>
                {junctions.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sim-start"
                className="text-xs font-semibold text-[#111827]"
              >
                Start Timestamp (UTC ISO-8601)
              </label>
              <input
                id="sim-start"
                type="text"
                required
                value={resolvedStartTimestamp}
                onChange={(e) => setStartTimestamp(e.target.value)}
                placeholder="2026-12-18T00:00:00.000Z"
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 font-mono text-xs text-[#111827]"
              />
            </div>

            <div>
              <label
                htmlFor="sim-intervals"
                className="text-xs font-semibold text-[#111827]"
              >
                Interval Count (1–96)
              </label>
              <input
                id="sim-intervals"
                type="number"
                min={1}
                max={96}
                required
                value={intervalCount}
                onChange={(e) =>
                  setIntervalCount(
                    Math.max(1, Math.min(96, Number(e.target.value) || 1))
                  )
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 font-mono text-sm text-[#111827]"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {overview.datasetRange.end ? (
                <button
                  type="button"
                  onClick={() =>
                    setStartTimestamp(overview.datasetRange.end ?? "")
                  }
                  className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] hover:border-[#FF6B00] hover:text-[#C2410C]"
                >
                  Next Contiguous Window
                </button>
              ) : null}
              {overview.datasetRange.start ? (
                <button
                  type="button"
                  onClick={() =>
                    setStartTimestamp(overview.datasetRange.start ?? "")
                  }
                  className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] hover:border-[#D97706] hover:text-[#B45309]"
                >
                  Test Duplicate Protection (Start)
                </button>
              ) : null}
            </div>

            <PulseButton
              type="submit"
              disabled={isGenerating || plannedObservations > 960}
              variant="primary"
              showArrow={false}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isGenerating ? "Running Simulation..." : "Generate Observations"}
              </span>
            </PulseButton>
          </div>

          {plannedObservations > 960 ? (
            <p className="mt-2 text-xs text-[#DC2626]">
              Reduce interval count or select a single junction (maximum 960
              observations per request).
            </p>
          ) : null}

          {receipt ? (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#15803D]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>
                  Inserted {receipt.insertedObservations} observations
                </strong>{" "}
                ({receipt.insertedVehicleCounts} category rows,{" "}
                {receipt.insertedTurningMovements} turning records) across{" "}
                {formatIstRange(receipt.windowStart, receipt.windowEnd)}.
                Overview analytics refreshed automatically.
              </div>
            </div>
          ) : null}

          {formNotice ? (
            <div
              className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs ${
                formNotice.tone === "amber"
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-mono font-semibold">
                  {formNotice.code}:
                </span>{" "}
                {formNotice.message}
              </div>
            </div>
          ) : null}
        </form>
      </section>

      {/* Read-Only Client-Side Observation Playback */}
      <section
        aria-labelledby="sim-playback-heading"
        className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
      >
        <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="sim-playback-heading"
                className="text-base font-semibold text-[#111827]"
              >
                Simulated Timeline Playback
              </h2>
              <Badge tone="neutral">Client-Side Replay &middot; Zero DB Writes</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Step through up to 48 stored 15-minute intervals returned by{" "}
              <code className="font-mono">GET /api/v1/analytics/traffic-trends</code>{" "}
              without mutating PostgreSQL records.
            </p>
          </div>

          {playbackBuckets.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <PulseButton
                type="button"
                variant="primary"
                showArrow={false}
                disabled={playbackBuckets.length <= 1}
                onClick={handleTogglePlay}
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </PulseButton>

              <button
                type="button"
                onClick={handleResetPlayback}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>

              <div
                role="group"
                aria-label="Playback speed"
                className="inline-flex h-9 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5"
              >
                {([1, 2, 4] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    aria-pressed={playbackSpeed === spd}
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`rounded-md px-2.5 text-xs font-semibold transition-colors ${
                      playbackSpeed === spd
                        ? "bg-[#171717] text-white shadow-xs"
                        : "text-[#64748B] hover:text-[#111827]"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {playbackError ? (
          <div className="mt-4">
            <AnalyticsErrorState
              title="Unable to load playback timeline"
              code={playbackError.code}
              message={playbackError.message}
              onRetry={reload}
            />
          </div>
        ) : playbackBuckets.length === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No stored 15-minute observations available for playback"
              description="Generate a synthetic batch above or initialize demo network observations in Supabase."
            />
          </div>
        ) : (
          (() => {
            const activeBucket = playbackBuckets[clampedPlaybackIndex];
            const congLevel = classifyCongestionLevel(
              activeBucket.averageCongestionIndex
            );
            const chartSeries = playbackBuckets.map((b, idx) => ({
              labelIst: formatIstTime(b.bucketStart),
              rangeIst: formatIstRange(b.bucketStart, b.bucketEnd),
              totalVehicles: b.totalVehicles,
              isActive: idx === clampedPlaybackIndex,
            }));
            const categoryEntries = (
              Object.keys(CATEGORY_VISUAL_META) as VehicleCategoryCode[]
            ).map((code) => ({
              code,
              label: CATEGORY_VISUAL_META[code].shortName,
              color: CATEGORY_VISUAL_META[code].color,
              count: activeBucket.vehicleCategoryTotals[code] ?? 0,
            }));

            return (
              <div className="mt-4 space-y-4">
                {/* Timeline Scrubber */}
                <div className="flex flex-col gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3 sm:flex-1">
                    <label
                      htmlFor="sim-playback-scrubber"
                      className="shrink-0 text-xs font-semibold text-[#111827]"
                    >
                      Step {clampedPlaybackIndex + 1} / {playbackBuckets.length}
                    </label>
                    <input
                      id="sim-playback-scrubber"
                      type="range"
                      min={0}
                      max={Math.max(0, playbackBuckets.length - 1)}
                      value={clampedPlaybackIndex}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setPlaybackIndex(Number(e.target.value));
                      }}
                      className="h-2 w-full cursor-pointer accent-[#FF6B00]"
                    />
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#C2410C] tabular-nums sm:shrink-0">
                    {formatIstRange(
                      activeBucket.bucketStart,
                      activeBucket.bucketEnd
                    )}
                  </span>
                </div>

                {/* Active Step Metrics + Chart */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                  <div className="space-y-3 xl:col-span-5">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <span className="text-xs text-[#64748B]">
                          Interval Vehicles
                        </span>
                        <div className="mt-1 font-mono text-lg font-bold text-[#111827] tabular-nums">
                          {activeBucket.totalVehicles.toLocaleString("en-US")}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <span className="text-xs text-[#64748B]">
                          Congestion Tier
                        </span>
                        <div className="mt-1.5 flex items-center gap-2">
                          <CongestionBadge level={congLevel} />
                          <span className="font-mono text-xs font-semibold text-[#475569] tabular-nums">
                            {activeBucket.averageCongestionIndex.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <span className="flex items-center gap-1 text-xs text-[#64748B]">
                          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Est. Speed</span>
                        </span>
                        <div className="mt-1 font-mono text-sm font-semibold text-[#111827] tabular-nums">
                          {activeBucket.averageSpeedKmh !== null
                            ? `${activeBucket.averageSpeedKmh.toFixed(1)} km/h`
                            : "N/A"}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                        <span className="text-xs text-[#64748B]">
                          Total PCU
                        </span>
                        <div className="mt-1 font-mono text-sm font-semibold text-[#111827] tabular-nums">
                          {activeBucket.totalPcu.toLocaleString("en-US", {
                            maximumFractionDigits: 1,
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
                      <div className="mb-2 text-xs font-semibold text-[#111827]">
                        Active Interval 7-Class Mix
                      </div>
                      <div className="space-y-1.5">
                        {categoryEntries.map((cat) => {
                          const sharePct =
                            activeBucket.totalVehicles > 0
                              ? (cat.count / activeBucket.totalVehicles) * 100
                              : 0;
                          return (
                            <div key={cat.code} className="text-xs">
                              <div className="flex items-center justify-between">
                                <span className="text-[#475569]">
                                  {cat.label}
                                </span>
                                <span className="font-mono font-medium text-[#111827] tabular-nums">
                                  {cat.count.toLocaleString("en-US")} (
                                  {sharePct.toFixed(1)}%)
                                </span>
                              </div>
                              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.min(100, sharePct)}%`,
                                    backgroundColor: cat.color,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 xl:col-span-7">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111827]">
                        Playback Volume Profile (15-min Stored Intervals)
                      </span>
                      <span className="font-mono text-[#C2410C]">
                        Active: {formatIstTime(activeBucket.bucketStart)} IST
                      </span>
                    </div>
                    {!isClient ? (
                      <AnalyticsLoadingState heightClass="h-[260px]" />
                    ) : (
                      <div className="h-[260px] w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={chartSeries}
                            margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient
                                id="simPlayFill"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="5%"
                                  stopColor="#FF6B00"
                                  stopOpacity={0.25}
                                />
                                <stop
                                  offset="95%"
                                  stopColor="#FF6B00"
                                  stopOpacity={0.02}
                                />
                              </linearGradient>
                            </defs>
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#E5E7EB"
                            />
                            <XAxis
                              dataKey="labelIst"
                              tick={{ fontSize: 11, fill: "#64748B" }}
                              minTickGap={20}
                            />
                            <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                            <Tooltip
                              wrapperStyle={{ zIndex: 50, outline: "none" }}
                              contentStyle={{
                                backgroundColor: "#FFFFFF",
                                borderColor: "#E5E7EB",
                                borderRadius: "10px",
                                color: "#111827",
                              }}
                              formatter={(val) => [
                                Number(val ?? 0).toLocaleString("en-US"),
                                "Observed Vehicles",
                              ]}
                              labelFormatter={(_, payload) =>
                                (
                                  payload?.[0]?.payload as {
                                    rangeIst?: string;
                                  }
                                )?.rangeIst ?? ""
                              }
                            />
                            <ReferenceLine
                              x={formatIstTime(activeBucket.bucketStart)}
                              stroke="#C2410C"
                              strokeWidth={2}
                              strokeDasharray="4 2"
                            />
                            <Area
                              type="monotone"
                              dataKey="totalVehicles"
                              stroke="#FF6B00"
                              strokeWidth={2}
                              fill="url(#simPlayFill)"
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()
        )}
      </section>
    </div>
  );
}
