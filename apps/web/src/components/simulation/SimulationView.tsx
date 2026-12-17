"use client";

import {
  AlertCircle,
  BarChart2,
  Car,
  CheckCircle2,
  Database,
  Info,
  MapPin,
  Play,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import {
  AnalyticsEmptyState,
  AnalyticsErrorState,
  AnalyticsLoadingState,
} from "@/components/dashboard/AnalyticsStates";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { StaggerGroup, StaggerItem } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { PulseButton } from "@/components/ui/PulseButton";
import {
  fetchAnalyticsOverview,
  fetchJunctions,
  fetchSimulationScenarios,
  generateSimulation,
  isApiClientError,
} from "@/lib/api-client";
import { formatIstRange } from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  JunctionDto,
  OverviewAnalyticsDto,
  SimulationGenerateResponse,
  SimulationScenarioDto,
} from "@/types/api";

interface LoadedSimulationState {
  scenarios: SimulationScenarioDto[];
  junctions: JunctionDto[];
  overview: OverviewAnalyticsDto;
}

export function SimulationView() {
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
      <StaggerGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            label="Active Scenarios"
            value={String(scenarios.length)}
            unit="configured"
            context="Loaded from simulation_scenarios table."
            badgeText="Database"
            tone="neutral"
            icon={
              <Database className="h-4 w-4 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Stored Observations"
            value={overview.totalObservations.toLocaleString("en-US")}
            unit="records"
            context={`Range: ${formatIstRange(
              overview.datasetRange.start,
              overview.datasetRange.end
            )}`}
            badgeText="Simulated"
            tone="brand"
            icon={
              <BarChart2 className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Total Vehicles Stored"
            value={overview.totalVehicles.toLocaleString("en-US")}
            unit="vehicles"
            context={`PCU: ${overview.totalPcu.toLocaleString("en-US", {
              maximumFractionDigits: 1,
            })}`}
            badgeText="Overview"
            tone="brand"
            icon={<Car className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />}
          />
        </StaggerItem>

        <StaggerItem>
          <KpiCard
            label="Active Demo Junctions"
            value={String(junctions.length)}
            unit="nodes"
            context={`${overview.observedJunctionCount} with simulated records.`}
            badgeText="Network"
            tone="neutral"
            icon={
              <MapPin className="h-4 w-4 text-[#111827]" aria-hidden="true" />
            }
          />
        </StaggerItem>
      </StaggerGroup>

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
                onChange={(e) => setTargetJunctionId(e.target.value)}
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
    </div>
  );
}
