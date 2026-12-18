"use client";

import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Info,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
import { AiTrafficPredictorPanel } from "@/components/forecasting/AiTrafficPredictorPanel";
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
  fetchForecastById,
  fetchForecastComparison,
  fetchForecasts,
  fetchJunctionForecasts,
  fetchJunctions,
  fetchSimulationScenarios,
  fetchTrafficTrends,
  generateForecasts,
  isApiClientError,
} from "@/lib/api-client";
import {
  formatIstDateTime,
  formatIstRange,
  formatIstTime,
} from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  ForecastComparisonDto,
  ForecastGenerateResponse,
  ForecastRecordDto,
  JunctionDto,
  OverviewAnalyticsDto,
  SimulationScenarioDto,
  TrafficTrendsDto,
} from "@/types/api";

type HorizonOption = 15 | 30 | 60 | 120;

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface LoadedForecastState {
  junctions: JunctionDto[];
  scenarios: SimulationScenarioDto[];
  overview: OverviewAnalyticsDto;
  forecasts: ForecastRecordDto[];
  comparison: ForecastComparisonDto;
  observedTrends: TrafficTrendsDto;
}

export function ForecastingView() {
  const isClient = useIsClient();

  const [selectedJunctionId, setSelectedJunctionId] = useState<string>("all");
  const [horizonFilter, setHorizonFilter] = useState<"all" | HorizonOption>(120);

  const [genScenarioId, setGenScenarioId] = useState<string>("");
  const [genHorizon, setGenHorizon] = useState<HorizonOption>(60);
  const [genStartTimestamp, setGenStartTimestamp] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genReceipt, setGenReceipt] = useState<ForecastGenerateResponse | null>(
    null
  );
  const [genNotice, setGenNotice] = useState<{
    tone: "amber" | "red";
    code: string;
    message: string;
  } | null>(null);

  const [inspectedForecast, setInspectedForecast] =
    useState<ForecastRecordDto | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [tablePage, setTablePage] = useState(1);

  const requestKey = `${selectedJunctionId}|${horizonFilter}`;
  const { data: state, error, isLoading, reload } =
    useApiResource<LoadedForecastState>(requestKey, async (signal) => {
      const [junctionsRes, scenariosRes, overviewRes] = await Promise.all([
        fetchJunctions(signal),
        fetchSimulationScenarios(signal),
        fetchAnalyticsOverview(undefined, signal),
      ]);

      const scopedJunctionId =
        selectedJunctionId !== "all" ? selectedJunctionId : undefined;
      const activeHorizon = horizonFilter === "all" ? undefined : horizonFilter;

      const [forecastList, comparisonRes, trendsRes] = await Promise.all([
        scopedJunctionId
          ? fetchJunctionForecasts(
              scopedJunctionId,
              { horizonMinutes: activeHorizon, limit: 200 },
              signal
            ).then((r) => r.data.forecasts)
          : fetchForecasts(
              { horizonMinutes: activeHorizon, limit: 200 },
              signal
            ).then((r) => r.data),
        fetchForecastComparison(
          {
            junctionId: scopedJunctionId,
            horizonMinutes: activeHorizon,
            limit: 200,
          },
          signal
        ),
        fetchTrafficTrends(
          {
            junctionId: scopedJunctionId,
            intervalMinutes: 15,
            limit: 200,
          },
          signal
        ),
      ]);

      return {
        junctions: junctionsRes.data,
        scenarios: scenariosRes.data,
        overview: overviewRes.data,
        forecasts: forecastList,
        comparison: comparisonRes.data,
        observedTrends: trendsRes.data,
      };
    });

  const resolvedScenarioId =
    genScenarioId ||
    state?.scenarios.find((s) => s.isDefault)?.id ||
    state?.scenarios[0]?.id ||
    "";
  const resolvedStartTimestamp =
    genStartTimestamp || state?.overview.datasetRange.end || "";

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenReceipt(null);
    setGenNotice(null);
    setIsGenerating(true);
    try {
      const res = await generateForecasts({
        ...(resolvedScenarioId ? { scenarioId: resolvedScenarioId } : {}),
        ...(selectedJunctionId !== "all"
          ? { junctionIds: [selectedJunctionId] }
          : {}),
        startTimestamp: resolvedStartTimestamp.trim(),
        horizonMinutes: genHorizon,
        intervalMinutes: 15,
      });
      setGenReceipt(res.data);
      setHorizonFilter(genHorizon);
      reload();
    } catch (err) {
      if (isApiClientError(err)) {
        setGenNotice({
          tone: err.status === 409 ? "amber" : "red",
          code: err.code,
          message:
            err.status === 409
              ? "Forecasts already exist for this scenario, junction set, and target timestamp window. Showing stored predictions below."
              : err.message,
        });
      } else {
        setGenNotice({
          tone: "red",
          code: "UNEXPECTED_ERROR",
          message: "Failed to trigger forecast generation.",
        });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleInspectForecast = async (id: string) => {
    setIsInspecting(true);
    try {
      const res = await fetchForecastById(id);
      setInspectedForecast(res.data);
    } catch {
      const localMatch = state?.forecasts.find((f) => f.id === id) ?? null;
      setInspectedForecast(localMatch);
    } finally {
      setIsInspecting(false);
    }
  };

  const combinedChartData = useMemo(() => {
    if (!state) return [];
    const byInterval = new Map<
      string,
      {
        intervalStart: string;
        labelIst: string;
        rangeIst: string;
        observedVehicles: number | null;
        predictedVehicles: number | null;
        confidenceBand: [number, number] | null;
        confidenceScoreAvg: number | null;
      }
    >();

    const recentObserved = state.observedTrends.buckets.slice(-24);
    for (const obs of recentObserved) {
      byInterval.set(obs.bucketStart, {
        intervalStart: obs.bucketStart,
        labelIst: formatIstTime(obs.bucketStart),
        rangeIst: formatIstRange(obs.bucketStart, obs.bucketEnd),
        observedVehicles: obs.totalVehicles,
        predictedVehicles: null,
        confidenceBand: null,
        confidenceScoreAvg: null,
      });
    }

    if (state.forecasts.length > 0) {
      const latestGen = state.forecasts.reduce(
        (max, f) =>
          Date.parse(f.forecastGeneratedAt) > Date.parse(max)
            ? f.forecastGeneratedAt
            : max,
        state.forecasts[0].forecastGeneratedAt
      );
      const latestForecasts = state.forecasts.filter(
        (f) => f.forecastGeneratedAt === latestGen
      );
      const aggByStart = new Map<
        string,
        {
          start: string;
          end: string;
          sum: number;
          lowerSum: number;
          upperSum: number;
          hasBand: boolean;
          scoreSum: number;
          scoreCount: number;
        }
      >();
      for (const f of latestForecasts) {
        const hasBothBounds =
          f.confidenceLower !== null && f.confidenceUpper !== null;
        const cur = aggByStart.get(f.targetIntervalStart);
        if (cur) {
          cur.sum += f.predictedVehicleCount;
          if (hasBothBounds) {
            cur.lowerSum += f.confidenceLower ?? 0;
            cur.upperSum += f.confidenceUpper ?? 0;
            cur.hasBand = true;
          }
          if (f.confidenceScore !== null) {
            cur.scoreSum += f.confidenceScore;
            cur.scoreCount += 1;
          }
        } else {
          aggByStart.set(f.targetIntervalStart, {
            start: f.targetIntervalStart,
            end: f.targetIntervalEnd,
            sum: f.predictedVehicleCount,
            lowerSum: hasBothBounds ? (f.confidenceLower ?? 0) : 0,
            upperSum: hasBothBounds ? (f.confidenceUpper ?? 0) : 0,
            hasBand: hasBothBounds,
            scoreSum: f.confidenceScore ?? 0,
            scoreCount: f.confidenceScore !== null ? 1 : 0,
          });
        }
      }
      for (const [startIso, val] of aggByStart.entries()) {
        const existing = byInterval.get(startIso);
        const band: [number, number] | null = val.hasBand
          ? [val.lowerSum, val.upperSum]
          : null;
        const avgScore =
          val.scoreCount > 0 ? val.scoreSum / val.scoreCount : null;
        if (existing) {
          existing.predictedVehicles = val.sum;
          existing.confidenceBand = band;
          existing.confidenceScoreAvg = avgScore;
        } else {
          byInterval.set(startIso, {
            intervalStart: startIso,
            labelIst: formatIstTime(startIso),
            rangeIst: formatIstRange(val.start, val.end),
            observedVehicles: null,
            predictedVehicles: val.sum,
            confidenceBand: band,
            confidenceScoreAvg: avgScore,
          });
        }
      }
    }

    return Array.from(byInterval.values()).sort(
      (a, b) => Date.parse(a.intervalStart) - Date.parse(b.intervalStart)
    );
  }, [state]);

  if (isLoading && !state) {
    return (
      <div className="space-y-6">
        <AnalyticsLoadingState heightClass="h-[140px]" />
        <AnalyticsLoadingState heightClass="h-[340px]" />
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

  const { junctions, scenarios, overview, forecasts, comparison } = state;
  const evalMetrics = comparison.evaluation;
  const activeInspect = inspectedForecast ?? forecasts[0] ?? null;

  const latestForecastByJunction = new Map<string, ForecastRecordDto>();
  for (const f of forecasts) {
    const existing = latestForecastByJunction.get(f.junctionId);
    if (
      !existing ||
      Date.parse(f.forecastGeneratedAt) > Date.parse(existing.forecastGeneratedAt)
    ) {
      latestForecastByJunction.set(f.junctionId, f);
    }
  }
  const forecastMapNodes: MapJunctionNode[] = junctions.map((j) => {
    const fc = latestForecastByJunction.get(j.id);
    return {
      id: j.id,
      code: j.code,
      name: j.name,
      corridor: j.corridor ?? "Demo Corridor",
      latitude: j.latitude,
      longitude: j.longitude,
      primaryMetricLabel: "Predicted",
      primaryMetricValue: fc
        ? `${fc.predictedVehicleCount.toLocaleString("en-US")} veh`
        : "Pending",
      secondaryMetricLabel: "Confidence",
      secondaryMetricValue:
        fc && fc.confidenceScore !== null
          ? `${Math.round(fc.confidenceScore * 100)}%`
          : "N/A",
      congestionLevel: fc?.predictedCongestionLevel ?? null,
      congestionIndex: fc?.predictedCongestionIndex ?? null,
      isPredicted: true,
    };
  });

  const backtestSuggestion = (() => {
    if (!overview.datasetRange.start || !overview.datasetRange.end) return "";
    const s = Date.parse(overview.datasetRange.start);
    const e = Date.parse(overview.datasetRange.end);
    if (e - s >= 6 * 60 * 60 * 1000) {
      return new Date(s + Math.floor((e - s) / 2)).toISOString();
    }
    return overview.datasetRange.end;
  })();

  return (
    <div className="space-y-6">
      {/* Data Honesty & Model Notice */}
      <section className="flex flex-col gap-3 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DDD6FE] bg-white">
            <Info className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#111827]">
                Statistical Short-Term Forecast Engine
              </span>
              <Badge tone="forecast">Predicted (Simulated Basis)</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#4C1D95]">
              Forecasts use a transparent weighted-recency + time-of-day
              statistical baseline derived strictly from simulated observations.
              Observed and predicted series remain separate in PostgreSQL and in
              charts.
            </p>
          </div>
        </div>
      </section>

      {/* Experimental AI ML Traffic Predictor & Grounded Explanation */}
      <AiTrafficPredictorPanel
        junctions={junctions}
        scenarios={scenarios}
        overview={overview}
        observedTrends={state.observedTrends}
        activeJunctionFilter={selectedJunctionId}
        isClient={isClient}
      />

      {/* Query Scope + Forecast Generation Form */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-5">
          <h2 className="text-base font-semibold text-[#111827]">
            Forecast Query Scope
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Filter stored forecast batches and observed-vs-predicted accuracy metrics
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="fc-junction-select"
                className="text-xs font-semibold text-[#111827]"
              >
                Junction Filter
              </label>
              <select
                id="fc-junction-select"
                value={selectedJunctionId}
                onChange={(e) => {
                  setTablePage(1);
                  setSelectedJunctionId(e.target.value);
                }}
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
              >
                <option value="all">
                  All Demo Junctions ({junctions.length})
                </option>
                {junctions.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="text-xs font-semibold text-[#111827]">
                Forecast Horizon Filter
              </span>
              <div className="mt-1 grid grid-cols-5 gap-1 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5">
                {(["all", 15, 30, 60, 120] as const).map((h) => {
                  const active = horizonFilter === h;
                  return (
                    <button
                      key={String(h)}
                      type="button"
                      onClick={() => {
                        setTablePage(1);
                        setHorizonFilter(h);
                      }}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[#7C3AED] text-white shadow-xs"
                          : "text-[#64748B] hover:text-[#111827]"
                      }`}
                    >
                      {h === "all" ? "All" : `${h}m`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleGenerate}
          className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Generate Short-Term Forecasts
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Calls <code className="font-mono">POST /api/v1/forecasts/generate</code> on user request
              </p>
            </div>
            <Badge tone="forecast">15-min intervals</Badge>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="fc-gen-scenario"
                className="text-xs font-semibold text-[#111827]"
              >
                Scenario
              </label>
              <select
                id="fc-gen-scenario"
                value={resolvedScenarioId}
                onChange={(e) => setGenScenarioId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#111827]"
              >
                {scenarios.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fc-gen-horizon"
                className="text-xs font-semibold text-[#111827]"
              >
                Horizon
              </label>
              <select
                id="fc-gen-horizon"
                value={genHorizon}
                onChange={(e) =>
                  setGenHorizon(Number(e.target.value) as HorizonOption)
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#111827]"
              >
                <option value={15}>15 minutes (1 step)</option>
                <option value={30}>30 minutes (2 steps)</option>
                <option value={60}>60 minutes (4 steps)</option>
                <option value={120}>120 minutes (8 steps)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="fc-gen-start"
                className="text-xs font-semibold text-[#111827]"
              >
                Start Timestamp (UTC ISO)
              </label>
              <input
                id="fc-gen-start"
                type="text"
                required
                value={resolvedStartTimestamp}
                onChange={(e) => setGenStartTimestamp(e.target.value)}
                placeholder="2026-12-18T00:00:00.000Z"
                className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 font-mono text-xs text-[#111827]"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {overview.datasetRange.end ? (
                <button
                  type="button"
                  onClick={() =>
                    setGenStartTimestamp(overview.datasetRange.end ?? "")
                  }
                  className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] hover:border-[#7C3AED] hover:text-[#6D28D9]"
                >
                  Use Dataset End (Forward)
                </button>
              ) : null}
              {backtestSuggestion ? (
                <button
                  type="button"
                  onClick={() => setGenStartTimestamp(backtestSuggestion)}
                  className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] hover:border-[#7C3AED] hover:text-[#6D28D9]"
                >
                  Use Midpoint (Backtest)
                </button>
              ) : null}
            </div>

            <PulseButton
              type="submit"
              disabled={isGenerating || !resolvedStartTimestamp}
              variant="secondary"
              showArrow={false}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isGenerating ? "Generating Forecasts..." : "Generate Forecast"}
              </span>
            </PulseButton>
          </div>

          {genReceipt ? (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#15803D]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>
                  Created {genReceipt.insertedForecasts} forecast rows
                </strong>{" "}
                ({genReceipt.junctionsProcessed} junctions &middot;{" "}
                {genReceipt.horizonMinutes}m horizon &middot;{" "}
                {formatIstRange(
                  genReceipt.forecastRange.start,
                  genReceipt.forecastRange.end
                )}
                ).
              </div>
            </div>
          ) : null}

          {genNotice ? (
            <div
              className={`mt-3 flex items-start gap-2 rounded-lg border p-3 text-xs ${
                genNotice.tone === "amber"
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-mono font-semibold">{genNotice.code}:</span>{" "}
                {genNotice.message}
              </div>
            </div>
          ) : null}
        </form>
      </section>

      {/* Evaluation Metrics KPIs */}
      <StaggerGroup className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 01"
            label="Stored Forecasts"
            value={String(forecasts.length)}
            unit="rows"
            context={
              selectedJunctionId === "all"
                ? "Across active demo junctions"
                : "Filtered to selected junction"
            }
            tone="forecast"
            icon={
              <TrendingUp
                className="h-3.5 w-3.5 text-[#7C3AED]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 02"
            label="Matched Backtests"
            value={String(evalMetrics.matchedCount)}
            unit={evalMetrics.status === "evaluated" ? "evaluated" : "pending"}
            context={
              evalMetrics.note ??
              "Matched predicted windows against stored observations"
            }
            tone="neutral"
            icon={
              <CheckCircle2
                className="h-3.5 w-3.5 text-[#111827]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 03"
            label="Vehicle MAE"
            value={
              evalMetrics.vehicleMetrics.mae !== null
                ? evalMetrics.vehicleMetrics.mae.toFixed(1)
                : "N/A"
            }
            unit={evalMetrics.vehicleMetrics.mae !== null ? "vehicles" : ""}
            context={
              evalMetrics.vehicleMetrics.rmse !== null
                ? `RMSE: ${evalMetrics.vehicleMetrics.rmse.toFixed(1)} vehicles`
                : "Run backtest window matching observations"
            }
            tone="brand"
            icon={
              <Sparkles className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
            }
          />
        </StaggerItem>

        <StaggerItem className="h-full">
          <KpiCard
            kpiCode="KPI 04"
            label="Mean Abs % Error"
            value={
              evalMetrics.vehicleMetrics.mape !== null
                ? `${evalMetrics.vehicleMetrics.mape.toFixed(2)}%`
                : "N/A"
            }
            unit={
              evalMetrics.pcuMetrics.mae !== null
                ? `PCU MAE ${evalMetrics.pcuMetrics.mae.toFixed(1)}`
                : ""
            }
            context="Evaluated only on overlapping observation intervals"
            tone="forecast"
            icon={
              <TrendingUp
                className="h-3.5 w-3.5 text-[#7C3AED]"
                aria-hidden="true"
              />
            }
          />
        </StaggerItem>
      </StaggerGroup>

      {evalMetrics.status !== "evaluated" ? (
        <section
          aria-label="Forecast backtest availability notice"
          className="flex items-start gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs text-[#475569]"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold text-[#111827]">
              Accuracy Evaluation Pending Overlapping Observations:
            </span>{" "}
            {evalMetrics.note ??
              "Stored forecasts target timestamps without matching actual simulated intervals. MAE, RMSE, and MAPE remain N/A rather than fabricated—select 'Use Midpoint (Backtest)' above to generate an evaluable backtest batch."}
          </div>
        </section>
      ) : null}

      {/* Primary Predictive Stage: Forecast Hotspot Map + Observed vs Predicted Timeline */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                Forecast Congestion Hotspots
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Predicted junction conditions from stored statistical forecast records.
              </p>
            </div>
            {selectedJunctionId !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setTablePage(1);
                  setSelectedJunctionId("all");
                }}
                className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#111827] hover:border-[#7C3AED] hover:text-[#6D28D9]"
              >
                All Nodes
              </button>
            ) : null}
          </div>

          <CorridorLeafletMap
            nodes={forecastMapNodes}
            selectedJunctionId={
              selectedJunctionId !== "all" ? selectedJunctionId : null
            }
            onSelectJunction={(jId) => {
              setTablePage(1);
              setSelectedJunctionId((prev) => (prev === jId ? "all" : jId));
            }}
            heightClass="h-[300px]"
            modeLabel="Predicted Hotspot Map (Sim Basis)"
          />
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold tracking-tight text-[#111827]">
                Simulated Observations vs. Predicted Traffic Volume
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Solid orange shows recent simulated observations; dashed violet
                shows statistical predictions with shaded confidence bounds for the
                latest forecast batch.
              </p>
            </div>
            <Badge tone="forecast">Predicted + Confidence Band</Badge>
          </div>

          <div className="mt-4">
            {combinedChartData.length === 0 ? (
              <AnalyticsEmptyState
                title="No observations or forecasts available"
                description="Generate a simulation or forecast batch to inspect timelines."
              />
            ) : !isClient ? (
              <AnalyticsLoadingState heightClass="h-[300px]" />
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={combinedChartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis
                      dataKey="labelIst"
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      minTickGap={22}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      tickFormatter={(v: number) => v.toLocaleString("en-US")}
                    />
                    <Tooltip
                      wrapperStyle={{ zIndex: 50, outline: "none" }}
                      content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) {
                        return null;
                      }
                      const d = payload[0].payload as (typeof combinedChartData)[number];
                      return (
                        <div className="min-w-[220px] rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs shadow-md">
                          <div className="font-semibold text-[#111827]">
                            {d.rangeIst}
                          </div>
                          {d.observedVehicles !== null ? (
                            <div className="mt-1.5 flex justify-between gap-4">
                              <span className="text-[#64748B]">
                                Observed (Simulated)
                              </span>
                              <span className="font-mono font-bold text-[#C2410C]">
                                {d.observedVehicles.toLocaleString("en-US")}
                              </span>
                            </div>
                          ) : null}
                          {d.predictedVehicles !== null ? (
                            <div className="mt-1 flex justify-between gap-4">
                              <span className="text-[#64748B]">
                                Predicted (Forecast)
                              </span>
                              <span className="font-mono font-bold text-[#7C3AED]">
                                {d.predictedVehicles.toLocaleString("en-US")}
                              </span>
                            </div>
                          ) : null}
                          {d.confidenceBand !== null ? (
                            <div className="mt-1 flex justify-between gap-4">
                              <span className="text-[#64748B]">
                                Confidence Band
                              </span>
                              <span className="font-mono font-medium text-[#4C1D95]">
                                {d.confidenceBand[0].toLocaleString("en-US")} –{" "}
                                {d.confidenceBand[1].toLocaleString("en-US")}
                              </span>
                            </div>
                          ) : null}
                          {d.confidenceScoreAvg !== null ? (
                            <div className="mt-1 flex justify-between gap-4">
                              <span className="text-[#64748B]">
                                Avg Confidence Score
                              </span>
                              <span className="font-mono font-medium text-[#111827]">
                                {Math.round(d.confidenceScoreAvg * 100)}%
                              </span>
                            </div>
                          ) : null}
                        </div>
                      );
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="confidenceBand"
                    name="Confidence Band"
                    fill="#7C3AED"
                    fillOpacity={0.14}
                    stroke="none"
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="observedVehicles"
                    name="Observed (Simulated)"
                    stroke="#FF6B00"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="predictedVehicles"
                    name="Predicted (Statistical Baseline)"
                    stroke="#7C3AED"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={{ r: 3, fill: "#7C3AED" }}
                    connectNulls={false}
                  />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Forecast Table + Single Forecast Breakdown */}
      <ScrollReveal>
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">
                Stored Forecast Intervals
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Select any row to fetch full 7-category breakdown via{" "}
                <code className="font-mono">GET /api/v1/forecasts/:id</code>
              </p>
            </div>
            <Badge tone="neutral">{forecasts.length} records</Badge>
          </div>

          {forecasts.length === 0 ? (
            <div className="mt-4">
              <AnalyticsEmptyState
                title="No forecast records matched this filter"
                description="Use the Generate Forecast form above or select All Horizons."
              />
            </div>
          ) : (
            (() => {
              const pageSize = 10;
              const totalPages = Math.max(
                1,
                Math.ceil(forecasts.length / pageSize)
              );
              const safePage = Math.min(Math.max(1, tablePage), totalPages);
              const startIdx = (safePage - 1) * pageSize;
              const pagedForecasts = forecasts.slice(
                startIdx,
                startIdx + pageSize
              );

              return (
                <>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] text-xs font-semibold text-[#64748B]">
                          <th className="pb-2.5 pr-3">Target Window (IST)</th>
                          <th className="pb-2.5 pr-3">Junction</th>
                          <th className="pb-2.5 pr-3 text-right">Horizon</th>
                          <th className="pb-2.5 pr-3 text-right">
                            Predicted Vehicles
                          </th>
                          <th className="hidden pb-2.5 pr-3 text-right sm:table-cell">
                            Confidence
                          </th>
                          <th className="pb-2.5 pr-3">Congestion</th>
                          <th className="pb-2.5 text-right">Inspect</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {pagedForecasts.map((f) => (
                          <tr
                            key={f.id}
                            className={`hover:bg-[#F8FAFC] ${
                              activeInspect?.id === f.id ? "bg-[#F5F3FF]/60" : ""
                            }`}
                          >
                            <td className="py-2.5 pr-3 font-mono text-xs text-[#111827]">
                              {formatIstRange(
                                f.targetIntervalStart,
                                f.targetIntervalEnd
                              )}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-[#111827]">
                                {f.junctionName ?? f.junctionId}
                              </div>
                              <div className="font-mono text-xs text-[#64748B]">
                                {f.junctionCode ?? ""}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-xs">
                              {f.horizonMinutes}m
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-semibold text-[#6D28D9]">
                              {f.predictedVehicleCount.toLocaleString("en-US")}
                            </td>
                            <td className="hidden py-2.5 pr-3 text-right font-mono text-xs text-[#475569] sm:table-cell">
                              {f.confidenceScore !== null
                                ? `${Math.round(f.confidenceScore * 100)}%`
                                : "N/A"}
                            </td>
                            <td className="py-2.5 pr-3">
                              <CongestionBadge
                                level={f.predictedCongestionLevel}
                              />
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleInspectForecast(f.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:border-[#7C3AED] hover:text-[#6D28D9]"
                              >
                                <Eye className="h-3 w-3" aria-hidden="true" />
                                <span>Details</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3 text-xs">
                    <span className="font-mono text-[#64748B] tabular-nums">
                      Page {safePage} of {totalPages} &middot; Showing{" "}
                      {startIdx + 1}–
                      {Math.min(startIdx + pageSize, forecasts.length)} of{" "}
                      {forecasts.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setTablePage(safePage - 1)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-semibold text-[#111827] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setTablePage(safePage + 1)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-semibold text-[#111827] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-[#111827]">
              Category Breakdown Inspector
            </h3>
            <Badge tone="forecast">Predicted</Badge>
          </div>

          {isInspecting ? (
            <div className="mt-4">
              <AnalyticsLoadingState heightClass="h-[220px]" />
            </div>
          ) : !activeInspect ? (
            <div className="mt-4">
              <AnalyticsEmptyState
                title="No forecast selected"
                description="Select a forecast row to inspect its 7-class vehicle split and confidence interval."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                <div className="font-semibold text-[#111827]">
                  {activeInspect.junctionName ?? activeInspect.junctionId}
                </div>
                <div className="mt-1 font-mono text-[#64748B]">
                  {formatIstRange(
                    activeInspect.targetIntervalStart,
                    activeInspect.targetIntervalEnd
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#E5E7EB] pt-2">
                  <div>
                    <span className="text-[#64748B]">Confidence Band</span>
                    <div className="font-mono font-semibold text-[#111827]">
                      {activeInspect.confidenceLower ?? "N/A"} –{" "}
                      {activeInspect.confidenceUpper ?? "N/A"}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Confidence Score</span>
                    <div className="font-mono font-semibold text-[#6D28D9]">
                      {activeInspect.confidenceScore !== null
                        ? `${Math.round(activeInspect.confidenceScore * 100)}%`
                        : "N/A"}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[#64748B]">Generated At</span>
                    <div className="font-mono font-medium text-[#111827]">
                      {formatIstDateTime(activeInspect.forecastGeneratedAt)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#E5E7EB] rounded-lg border border-[#E5E7EB]">
                {activeInspect.categoryBreakdown.map((cat) => (
                  <div
                    key={cat.categoryCode}
                    className="flex items-center justify-between px-3 py-2"
                  >
                    <span className="font-medium text-[#111827]">
                      {cat.categoryName}
                    </span>
                    <span className="font-mono font-semibold text-[#6D28D9] tabular-nums">
                      {cat.predictedVehicleCount.toLocaleString("en-US")} (
                      {cat.predictedPcu.toFixed(1)} PCU)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
      </ScrollReveal>
    </div>
  );
}
