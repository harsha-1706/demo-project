"use client";

import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  Info,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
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
import { Badge } from "@/components/ui/Badge";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import { PulseButton } from "@/components/ui/PulseButton";
import {
  buildAiPredictRequest,
} from "@/lib/ai-predictor-helpers";
import {
  explainAiPrediction,
  fetchAiModelEvaluation,
  fetchJunctionAiPredictions,
  fetchTrafficTrends,
  isApiClientError,
  predictTrafficWithAi,
} from "@/lib/api-client";
import { formatIstDateTime, formatIstRange, formatIstTime } from "@/lib/api-mappers";
import { useApiResource } from "@/lib/use-api-resource";
import type {
  AiEvaluationMetricsRow,
  AiModelEvaluationDto,
  AiPredictResponse,
  AiPredictionContinuityDto,
  AiStoredPredictionItem,
  JunctionDto,
  OverviewAnalyticsDto,
  SimulationScenarioDto,
  TrafficTrendsDto,
} from "@/types/api";

type HorizonOption = 15 | 30 | 60 | 120;

interface AiTrafficPredictorPanelProps {
  junctions: JunctionDto[];
  scenarios: SimulationScenarioDto[];
  overview: OverviewAnalyticsDto;
  observedTrends: TrafficTrendsDto;
  activeJunctionFilter: string;
  isClient: boolean;
}

const MODEL_LABELS: Record<string, string> = {
  weighted_diurnal_trend_v1: "weighted_diurnal_trend_v1 (Statistical)",
  ridge_regression: "Ridge Regression (Regularized Linear ML)",
  random_forest_regressor: "Random Forest Regressor (ML)",
  extra_trees_regressor: "Extra Trees Regressor (ML)",
  gradient_boosting_regressor: "Gradient Boosting Regressor (ML)",
};

function formatContinuityMessage(c: AiPredictionContinuityDto): {
  tone: "low" | "moderate";
  title: string;
  detail: string;
} {
  if (c.status === "contiguous") {
    return {
      tone: "low",
      title: "Historical data is sufficiently recent",
      detail: `Contiguous 15-minute observations verified up to ${formatIstDateTime(c.latestObservationEnd)} (${c.originGapMinutes}m gap before prediction origin; ${c.contiguousLagCount} contiguous lag intervals).`,
    };
  }
  if (c.status === "minor_gap_detected") {
    return {
      tone: "moderate",
      title: "Some recent intervals are missing",
      detail: `Latest observation ended ${c.originGapMinutes}m before origin (within the ${c.maxAllowedOriginGapMinutes}m continuity limit). Predictions remain usable with minor lag staleness.`,
    };
  }
  return {
    tone: "moderate",
    title: "Irregular gaps were detected in historical observations",
    detail: `${c.internalGapCount} internal gap(s) and ${c.irregularIntervalCount} irregular interval(s) found; lag features were safely isolated to the latest ${c.contiguousLagCount} contiguous interval(s).`,
  };
}

function isFiniteMetric(val: number | null | undefined): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

function resolveBetterPerformer(
  ml: AiEvaluationMetricsRow,
  stat: AiEvaluationMetricsRow,
  mlLabel: string
): { label: string; tone: "forecast" | "brand" | "neutral" } {
  if (
    !isFiniteMetric(ml.mae) ||
    !isFiniteMetric(stat.mae) ||
    !isFiniteMetric(ml.rmse) ||
    !isFiniteMetric(stat.rmse)
  ) {
    return { label: "Unavailable", tone: "neutral" };
  }
  if (ml.mae === stat.mae && ml.rmse === stat.rmse) {
    return { label: "Tie (MAE & RMSE)", tone: "neutral" };
  }
  if (ml.mae <= stat.mae && ml.rmse <= stat.rmse) {
    return { label: mlLabel, tone: "forecast" };
  }
  if (stat.mae <= ml.mae && stat.rmse <= ml.rmse) {
    return { label: "weighted_diurnal_trend_v1", tone: "brand" };
  }
  return ml.mae < stat.mae
    ? { label: `Split: ${mlLabel} (MAE) / Baseline (RMSE)`, tone: "neutral" }
    : { label: `Split: Baseline (MAE) / ${mlLabel} (RMSE)`, tone: "neutral" };
}

export function AiTrafficPredictorPanel({
  junctions,
  scenarios,
  overview,
  observedTrends,
  activeJunctionFilter,
  isClient,
}: AiTrafficPredictorPanelProps) {
  const [localJunctionId, setLocalJunctionId] = useState<string>("");
  const [horizonMinutes, setHorizonMinutes] = useState<HorizonOption>(60);
  const [startTimestamp, setStartTimestamp] = useState<string>("");
  const [persistOnRun, setPersistOnRun] = useState<boolean>(false);

  const [isPredicting, setIsPredicting] = useState(false);
  const [isExplaining, setIsExplaining] = useState(false);
  const [aiError, setAiError] = useState<{ code: string; message: string } | null>(
    null
  );
  const [predictionResult, setPredictionResult] =
    useState<AiPredictResponse | null>(null);
  const [junctionObservedTrends, setJunctionObservedTrends] =
    useState<TrafficTrendsDto | null>(null);

  const [isLoadingStored, setIsLoadingStored] = useState(false);
  const [storedError, setStoredError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [storedPredictions, setStoredPredictions] = useState<{
    junctionName: string;
    items: AiStoredPredictionItem[];
  } | null>(null);

  const [showPerFoldDetails, setShowPerFoldDetails] = useState(false);

  const {
    data: evaluation,
    error: evalError,
    isLoading: isEvalLoading,
    reload: reloadEvaluation,
  } = useApiResource<AiModelEvaluationDto>("ai-model-eval", async (signal) => {
    const res = await fetchAiModelEvaluation(signal);
    return res.data;
  });

  const resolvedJunctionId =
    localJunctionId ||
    (activeJunctionFilter !== "all" ? activeJunctionFilter : "") ||
    junctions[0]?.id ||
    "";

  const resolvedScenarioId =
    scenarios.find((s) => s.isDefault)?.id || scenarios[0]?.id || "";

  const backtestMidpoint = useMemo(() => {
    if (!overview.datasetRange.start || !overview.datasetRange.end) return "";
    const s = Date.parse(overview.datasetRange.start);
    const e = Date.parse(overview.datasetRange.end);
    if (e - s >= 6 * 60 * 60 * 1000) {
      return new Date(s + Math.floor((e - s) / 2)).toISOString();
    }
    return overview.datasetRange.end;
  }, [overview.datasetRange.end, overview.datasetRange.start]);

  const handleRunPrediction = async (e: React.FormEvent) => {
    e.preventDefault();
    const requestBuild = buildAiPredictRequest({
      junctionId: resolvedJunctionId,
      scenarioId: resolvedScenarioId,
      startTimestampInput: startTimestamp,
      horizonMinutes,
      persist: persistOnRun,
      includeExplanation: true,
    });
    if (!requestBuild.ok) {
      setAiError(requestBuild.error);
      setPredictionResult(null);
      return;
    }

    setAiError(null);
    // Clear previous predictions so stale results never linger if a stale-data error occurs
    setPredictionResult(null);
    setIsPredicting(true);
    try {
      const [predRes, trendRes] = await Promise.all([
        predictTrafficWithAi(requestBuild.payload),
        fetchTrafficTrends({
          junctionId: resolvedJunctionId,
          intervalMinutes: 15,
          limit: 500,
        }),
      ]);
      setPredictionResult(predRes.data);
      setJunctionObservedTrends(trendRes.data);
    } catch (err) {
      setPredictionResult(null);
      if (isApiClientError(err)) {
        setAiError({ code: err.code, message: err.message });
      } else {
        setAiError({
          code: "AI_PREDICTION_ERROR",
          message: "Failed to run ML traffic prediction.",
        });
      }
    } finally {
      setIsPredicting(false);
    }
  };

  const handleLoadStoredPredictions = async () => {
    if (!resolvedJunctionId) return;
    setStoredError(null);
    setIsLoadingStored(true);
    try {
      const res = await fetchJunctionAiPredictions(resolvedJunctionId, {
        horizonMinutes,
        live: false,
        limit: 50,
      });
      setStoredPredictions({
        junctionName: `${res.data.junction.name} (${res.data.junction.code})`,
        items: res.data.predictions,
      });
    } catch (err) {
      if (isApiClientError(err)) {
        setStoredError({ code: err.code, message: err.message });
      } else {
        setStoredError({
          code: "STORED_FETCH_ERROR",
          message: "Failed to retrieve stored ML predictions.",
        });
      }
    } finally {
      setIsLoadingStored(false);
    }
  };

  const handleRefreshExplanation = async () => {
    if (!predictionResult) return;
    setIsExplaining(true);
    try {
      const res = await explainAiPrediction({
        analyticsSummary: predictionResult.analyticsSummary,
      });
      setPredictionResult((prev) =>
        prev ? { ...prev, explanation: res.data.explanation } : prev
      );
    } catch {
      // Keep existing grounded explanation on transient error
    } finally {
      setIsExplaining(false);
    }
  };

  const mlChartData = useMemo(() => {
    if (!predictionResult) return [];
    const byStart = new Map<
      string,
      {
        intervalStart: string;
        labelIst: string;
        rangeIst: string;
        observedVehicles: number | null;
        mlPredictedVehicles: number | null;
        confidenceBand: [number, number] | null;
      }
    >();

    const activeTrends = junctionObservedTrends ?? observedTrends;
    const originMs = Date.parse(predictionResult.predictionOrigin);
    const priorBuckets = activeTrends.buckets
      .filter((b) => Date.parse(b.bucketEnd) <= originMs)
      .slice(-16);

    for (const b of priorBuckets) {
      byStart.set(b.bucketStart, {
        intervalStart: b.bucketStart,
        labelIst: formatIstTime(b.bucketStart),
        rangeIst: formatIstRange(b.bucketStart, b.bucketEnd),
        observedVehicles: b.totalVehicles,
        mlPredictedVehicles: null,
        confidenceBand: null,
      });
    }

    for (const p of predictionResult.predictions) {
      const existing = byStart.get(p.timestamp);
      if (existing) {
        existing.mlPredictedVehicles = p.predictedVehicleCount;
        existing.confidenceBand = [p.confidenceLower, p.confidenceUpper];
      } else {
        byStart.set(p.timestamp, {
          intervalStart: p.timestamp,
          labelIst: formatIstTime(p.timestamp),
          rangeIst: formatIstRange(p.timestamp, p.intervalEnd),
          observedVehicles: null,
          mlPredictedVehicles: p.predictedVehicleCount,
          confidenceBand: [p.confidenceLower, p.confidenceUpper],
        });
      }
    }

    return Array.from(byStart.values()).sort(
      (a, b) => Date.parse(a.intervalStart) - Date.parse(b.intervalStart)
    );
  }, [junctionObservedTrends, observedTrends, predictionResult]);

  const peakPrediction =
    predictionResult && predictionResult.predictions.length > 0
      ? predictionResult.predictions.reduce(
          (best, cur) =>
            cur.predictedVehicleCount > best.predictedVehicleCount ? cur : best,
          predictionResult.predictions[0]
        )
      : null;

  const activeContinuity =
    predictionResult?.continuity ?? predictionResult?.analyticsSummary?.continuity;
  const continuityDisplay = activeContinuity
    ? formatContinuityMessage(activeContinuity)
    : null;

  const macro15mComparison =
    evaluation?.validFoldAverageComparison ?? evaluation?.oneStepTestComparison;
  const selectedMlName = evaluation?.selectedModelType ?? "Random Forest Regressor";

  return (
    <section
      aria-label="AI ML Traffic Predictor"
      className="space-y-4 rounded-xl border border-[#DDD6FE] bg-white p-5 shadow-xs"
    >
      {/* Header & Honest ML Prototype Notice */}
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DDD6FE] bg-[#F5F3FF]">
            <Brain className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#111827]">
                AI Traffic Predictor (Experimental ML Module)
              </h2>
              <Badge tone="forecast">{selectedMlName}</Badge>
              <Badge tone="brand">Synthetic 24h Basis</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              Predicts 15-minute vehicle volumes, PCU, congestion tiers, and
              7-category splits using{" "}
              <code className="font-mono text-[#6D28D9]">
                traffic_ml_model_v1
              </code>{" "}
              trained on chronological synthetic observations with lag &amp;
              diurnal features.{" "}
              <span className="font-medium text-[#111827]">
                Prototype limitation:
              </span>{" "}
              24h synthetic training window does not capture weekly or seasonal
              real-world traffic patterns.
            </p>
          </div>
        </div>
      </div>

      {/* Predictor Controls */}
      <form
        onSubmit={handleRunPrediction}
        className="space-y-3 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-4"
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label
              htmlFor="ai-junction-select"
              className="text-xs font-semibold text-[#111827]"
            >
              Target Junction
            </label>
            <select
              id="ai-junction-select"
              value={resolvedJunctionId}
              onChange={(e) => {
                setLocalJunctionId(e.target.value);
                setAiError(null);
                setStoredPredictions(null);
                setStoredError(null);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827]"
            >
              {junctions.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} ({j.code})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="ai-horizon-select"
              className="text-xs font-semibold text-[#111827]"
            >
              Horizon
            </label>
            <select
              id="ai-horizon-select"
              value={horizonMinutes}
              onChange={(e) => {
                setHorizonMinutes(Number(e.target.value) as HorizonOption);
                setStoredPredictions(null);
                setStoredError(null);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827]"
            >
              <option value={15}>15 min (1 step)</option>
              <option value={30}>30 min (2 steps)</option>
              <option value={60}>60 min (4 steps)</option>
              <option value={120}>120 min (8 steps)</option>
            </select>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="ai-origin-input"
              className="text-xs font-semibold text-[#111827]"
            >
              Prediction Origin (UTC ISO &middot; Optional)
            </label>
            <div className="mt-1 flex gap-1.5">
              <input
                id="ai-origin-input"
                type="text"
                value={startTimestamp}
                onChange={(e) => setStartTimestamp(e.target.value)}
                placeholder="Auto (latest junction observation)"
                className="h-9 min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 font-mono text-xs text-[#111827]"
              />
              {startTimestamp.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={() => setStartTimestamp("")}
                  title="Clear override to use each junction's latest observation automatically"
                  className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs font-medium text-[#475569] hover:border-[#7C3AED] hover:text-[#6D28D9]"
                >
                  Auto
                </button>
              ) : null}
              {backtestMidpoint ? (
                <button
                  type="button"
                  onClick={() => setStartTimestamp(backtestMidpoint)}
                  title="Set origin to dataset midpoint for out-of-sample backtest"
                  className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs font-medium text-[#475569] hover:border-[#7C3AED] hover:text-[#6D28D9]"
                >
                  Midpoint
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex items-end lg:col-span-2">
            <PulseButton
              type="submit"
              disabled={isPredicting || !resolvedJunctionId}
              variant="secondary"
              showArrow={false}
              className="w-full justify-center"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPredicting ? "Predicting..." : "Run AI Predict"}</span>
            </PulseButton>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[#475569]">
            <input
              type="checkbox"
              checked={persistOnRun}
              onChange={(e) => setPersistOnRun(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#7C3AED]"
            />
            <span>
              Save prediction batch to{" "}
              <code className="font-mono text-[#111827]">traffic_forecasts</code>
            </span>
          </label>

          <button
            type="button"
            onClick={handleLoadStoredPredictions}
            disabled={isLoadingStored || !resolvedJunctionId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:border-[#7C3AED] hover:text-[#6D28D9] disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
            <span>
              {isLoadingStored ? "Loading Stored..." : "Load Stored ML Predictions"}
            </span>
          </button>
        </div>
      </form>

      {/* Stale Data / API Rejection Banner */}
      {aiError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <div className="space-y-1">
            <div className="font-semibold">
              {aiError.code === "STALE_HISTORICAL_DATA"
                ? "Prediction Rejected — Historical Observations Are Too Stale"
                : `Prediction Error (${aiError.code})`}
            </div>
            <p className="leading-relaxed">{aiError.message}</p>
            {aiError.code === "STALE_HISTORICAL_DATA" ? (
              <p className="text-[11px] text-[#B91C1C]">
                The predictor refuses to extrapolate from outdated 15-minute
                lags. Choose a prediction origin within 30 minutes of the latest
                recorded observation.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Prediction Results */}
      {predictionResult ? (
        <div className="space-y-4">
          {/* Continuity Status Banner */}
          {continuityDisplay ? (
            <div
              className={`flex flex-col gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                continuityDisplay.tone === "low"
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D]"
                  : "border-[#FDE68A] bg-[#FFFBEB] text-[#78350F]"
              }`}
            >
              <div className="flex items-start gap-2">
                {continuityDisplay.tone === "low" ? (
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                )}
                <div>
                  <div className="font-semibold">{continuityDisplay.title}</div>
                  <div className="mt-0.5 opacity-90">
                    {continuityDisplay.detail}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <Badge tone={continuityDisplay.tone}>
                  {activeContinuity?.status ?? "unknown"}
                </Badge>
                {predictionResult.storageStatus === "stored" ? (
                  <Badge tone="forecast">
                    Saved ({predictionResult.insertedForecasts} rows)
                  </Badge>
                ) : predictionResult.storageStatus === "already_stored" ? (
                  <Badge tone="neutral">Already Stored</Badge>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
              <div className="text-xs font-medium text-[#64748B]">
                Avg Predicted Volume
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-[#111827]">
                  {predictionResult.analyticsSummary.trend.averagePredictedVehicles.toLocaleString(
                    "en-US"
                  )}
                </span>
                <span className="text-xs text-[#64748B]">veh / 15m</span>
              </div>
              <div className="mt-1 text-xs text-[#475569]">
                Recent avg:{" "}
                {
                  predictionResult.analyticsSummary.historicalComparison
                    .recentAverageVehicles
                }{" "}
                veh/15m
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
              <div className="text-xs font-medium text-[#64748B]">
                Predicted Trend
              </div>
              <div className="mt-1 flex items-center gap-2">
                {predictionResult.analyticsSummary.trend.direction ===
                "decreasing" ? (
                  <TrendingDown className="h-4 w-4 text-[#16A34A]" />
                ) : (
                  <TrendingUp className="h-4 w-4 text-[#C2410C]" />
                )}
                <span className="text-base font-bold capitalize text-[#111827]">
                  {predictionResult.analyticsSummary.trend.direction}
                </span>
                <span className="font-mono text-xs font-semibold text-[#6D28D9]">
                  {predictionResult.analyticsSummary.trend.percentChange >= 0
                    ? "+"
                    : ""}
                  {predictionResult.analyticsSummary.trend.percentChange}%
                </span>
              </div>
              <div className="mt-1 text-xs text-[#475569]">
                Model: {predictionResult.modelType}
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
              <div className="text-xs font-medium text-[#64748B]">
                Peak Predicted Interval
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-[#6D28D9]">
                  {predictionResult.analyticsSummary.peakInterval.predictedVehicleCount.toLocaleString(
                    "en-US"
                  )}
                </span>
                <span className="text-xs text-[#64748B]">
                  veh ({predictionResult.analyticsSummary.peakInterval.predictedPCU}{" "}
                  PCU)
                </span>
              </div>
              <div className="mt-1 font-mono text-xs text-[#475569]">
                {formatIstRange(
                  predictionResult.analyticsSummary.peakInterval.timestamp,
                  predictionResult.analyticsSummary.peakInterval.intervalEnd
                )}
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
              <div className="text-xs font-medium text-[#64748B]">
                Peak Congestion Estimate
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                {peakPrediction ? (
                  <CongestionBadge level={peakPrediction.congestionTier} />
                ) : null}
                {peakPrediction ? (
                  <span className="font-mono text-xs text-[#475569]">
                    ~{peakPrediction.estimatedSpeedKmh} km/h
                  </span>
                ) : null}
              </div>
              <div className="mt-1.5 text-xs text-[#475569]">
                Index:{" "}
                {peakPrediction
                  ? peakPrediction.predictedCongestionIndex.toFixed(3)
                  : "N/A"}
              </div>
            </div>
          </div>

          {/* Chart + Grounded AI Explanation */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#111827]">
                    Historical vs. ML Predicted Volume ({predictionResult.junctionCode})
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Solid orange: synthetic observations &middot; Dashed violet:{" "}
                    {predictionResult.model}
                  </p>
                </div>
                <Badge tone="forecast">
                  {predictionResult.predictionHorizon}m Horizon
                </Badge>
              </div>

              <div className="mt-3 h-[260px] w-full">
                {!isClient || mlChartData.length === 0 ? (
                  <AnalyticsEmptyState
                    title="No timeline points"
                    description="Run AI prediction to plot historical vs ML predicted traffic."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={mlChartData}
                      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis
                        dataKey="labelIst"
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        minTickGap={20}
                      />
                      <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) {
                            return null;
                          }
                          const d =
                            payload[0].payload as (typeof mlChartData)[number];
                          return (
                            <div className="rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-xs shadow-md">
                              <div className="font-semibold text-[#111827]">
                                {d.rangeIst}
                              </div>
                              {d.observedVehicles !== null ? (
                                <div className="mt-1 text-[#C2410C]">
                                  Observed (Sim):{" "}
                                  <span className="font-mono font-bold">
                                    {d.observedVehicles}
                                  </span>
                                </div>
                              ) : null}
                              {d.mlPredictedVehicles !== null ? (
                                <div className="mt-1 text-[#6D28D9]">
                                  ML Predicted:{" "}
                                  <span className="font-mono font-bold">
                                    {d.mlPredictedVehicles}
                                  </span>
                                </div>
                              ) : null}
                              {d.confidenceBand ? (
                                <div className="mt-1 text-[#64748B]">
                                  Interval: {d.confidenceBand[0]} –{" "}
                                  {d.confidenceBand[1]}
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
                        name="ML Uncertainty Band"
                        fill="#7C3AED"
                        fillOpacity={0.14}
                        stroke="none"
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="observedVehicles"
                        name="Observed (Synthetic)"
                        stroke="#FF6B00"
                        strokeWidth={2.2}
                        dot={false}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="mlPredictedVehicles"
                        name="ML Predicted"
                        stroke="#7C3AED"
                        strokeWidth={2.5}
                        strokeDasharray="6 4"
                        dot={{ r: 3, fill: "#7C3AED" }}
                        connectNulls={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Grounded AI Explanation */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 xl:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[#111827]">
                      AI Prediction Explanation
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshExplanation}
                    disabled={isExplaining}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-medium text-[#475569] hover:border-[#7C3AED] hover:text-[#6D28D9] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isExplaining ? "animate-spin" : ""}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {predictionResult.explanation ? (
                  <div className="mt-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="forecast">
                        {predictionResult.explanation.llmUsed
                          ? `LLM (${predictionResult.explanation.provider})`
                          : "Grounded Analytics"}
                      </Badge>
                      <Badge tone="neutral">No fabricated numbers</Badge>
                    </div>
                    <p className="leading-relaxed text-[#111827]">
                      {predictionResult.explanation.summary}
                    </p>
                    <ul className="space-y-1.5 border-t border-[#E5E7EB] pt-2 text-[#475569]">
                      {predictionResult.explanation.highlights.map((bullet, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              {/* Dominant Category Split */}
              <div className="mt-3 border-t border-[#E5E7EB] pt-3">
                <div className="text-xs font-semibold text-[#111827]">
                  Predicted 7-Category Share (Total Across Horizon)
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                  {predictionResult.analyticsSummary.dominantCategories.map(
                    (cat) => (
                      <div
                        key={cat.categoryCode}
                        className="flex items-center justify-between rounded border border-[#E5E7EB] bg-white px-2 py-1"
                      >
                        <span className="truncate text-[#475569]">
                          {cat.categoryName}
                        </span>
                        <span className="font-mono font-semibold text-[#6D28D9]">
                          {cat.sharePct}%
                        </span>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Stored ML Predictions Section (Optional Retrieval via GET /api/v1/ai/predictions/:junctionId) */}
      {storedError ? (
        <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-mono font-semibold">{storedError.code}:</span>{" "}
            {storedError.message}
          </div>
        </div>
      ) : null}

      {storedPredictions ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#111827]">
                Stored ML Predictions &mdash; {storedPredictions.junctionName}
              </h3>
            </div>
            <Badge tone="forecast">
              {storedPredictions.items.length} stored row(s)
            </Badge>
          </div>

          {storedPredictions.items.length === 0 ? (
            <div className="mt-3">
              <AnalyticsEmptyState
                title="No stored ML predictions found"
                description="No persisted traffic_ml_model_v1 rows matched this junction and horizon. Enable 'Save prediction batch' and run AI Predict to persist rows."
              />
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                    <th className="py-1.5 pr-3 font-semibold">Interval (IST)</th>
                    <th className="py-1.5 pr-3 font-semibold">Horizon</th>
                    <th className="py-1.5 pr-3 font-semibold">Predicted Veh</th>
                    <th className="py-1.5 pr-3 font-semibold">PCU</th>
                    <th className="py-1.5 pr-3 font-semibold">Congestion</th>
                    <th className="py-1.5 font-semibold">Generated At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {storedPredictions.items.slice(0, 16).map((item) => (
                    <tr key={item.id} className="text-[#111827]">
                      <td className="py-1.5 pr-3 font-mono">
                        {formatIstRange(item.timestamp, item.intervalEnd)}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">
                        {item.horizonMinutes}m
                      </td>
                      <td className="py-1.5 pr-3 font-mono font-semibold text-[#6D28D9]">
                        {item.predictedVehicleCount.toLocaleString("en-US")}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">
                        {item.predictedPCU !== null ? item.predictedPCU.toFixed(1) : "N/A"}
                      </td>
                      <td className="py-1.5 pr-3">
                        <CongestionBadge level={item.congestionTier} />
                      </td>
                      <td className="py-1.5 font-mono text-[#64748B]">
                        {formatIstDateTime(item.forecastGeneratedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* Walk-Forward Model Evaluation Comparison */}
      {isEvalLoading && !evaluation ? (
        <AnalyticsLoadingState heightClass="h-[180px]" />
      ) : evalError && !evaluation ? (
        <AnalyticsErrorState
          code={evalError.code}
          message={evalError.message}
          onRetry={reloadEvaluation}
        />
      ) : evaluation ? (
        <div className="space-y-4 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Info className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#111827]">
                  Walk-Forward Chronological Evaluation ({selectedMlName} vs. Statistical Baseline)
                </h3>
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                Metrics below are{" "}
                <strong className="text-[#111827]">
                  macro averages across {evaluation.splitStrategy.validFoldsEvaluated ?? 3} valid chronological folds
                </strong>{" "}
                (averaged per-fold metrics, not pooled dataset totals; pooled
                cross-horizon metrics are not reported in{" "}
                <code className="font-mono">evaluation_report.json</code>).
                {evaluation.splitStrategy.excludedFolds &&
                evaluation.splitStrategy.excludedFolds.length > 0 ? (
                  <span>
                    {" "}
                    Excluded folds lacking target regime in prior training:{" "}
                    <code className="font-mono">
                      {evaluation.splitStrategy.excludedFolds.join(", ")}
                    </code>
                    .
                  </span>
                ) : null}
              </p>
            </div>
            <Badge tone="neutral">
              {evaluation.splitStrategy.trainSampleCount} train /{" "}
              {evaluation.splitStrategy.testSampleCount} holdout rows
            </Badge>
          </div>

          {/* Multi-Horizon Comparison (15m, 30m, 60m, 120m) */}
          {evaluation.multiStepHorizonComparison ? (
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111827]">
                  Multi-Horizon Macro Averages (15m &ndash; 120m Across Valid Folds)
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Honest comparison: statistical baseline uses analytical diurnal curves
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                      <th className="py-1.5 pr-3 font-semibold">Horizon</th>
                      <th className="py-1.5 pr-3 font-semibold">Samples</th>
                      <th className="py-1.5 pr-3 font-semibold">
                        ML ({selectedMlName}) MAE / RMSE / MAPE
                      </th>
                      <th className="py-1.5 pr-3 font-semibold">
                        weighted_diurnal_trend_v1 MAE / RMSE / MAPE
                      </th>
                      <th className="py-1.5 font-semibold">Better Performer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {(["15m", "30m", "60m", "120m"] as const).map((hKey) => {
                      const row = evaluation.multiStepHorizonComparison[hKey];
                      if (!row) return null;
                      const winner = resolveBetterPerformer(
                        row.mlModel,
                        row.statisticalBaseline,
                        selectedMlName
                      );
                      return (
                        <tr key={hKey} className="text-[#111827]">
                          <td className="py-2 pr-3 font-mono font-semibold">
                            {hKey} ({row.steps} step{row.steps > 1 ? "s" : ""})
                          </td>
                          <td className="py-2 pr-3 font-mono text-[#475569]">
                            {row.sampleCount.toLocaleString("en-US")}
                          </td>
                          <td className="py-2 pr-3 font-mono">
                            {row.mlModel.mae ?? "N/A"} / {row.mlModel.rmse ?? "N/A"} /{" "}
                            {row.mlModel.mape !== null ? `${row.mlModel.mape}%` : "N/A"}
                          </td>
                          <td className="py-2 pr-3 font-mono">
                            {row.statisticalBaseline.mae ?? "N/A"} /{" "}
                            {row.statisticalBaseline.rmse ?? "N/A"} /{" "}
                            {row.statisticalBaseline.mape !== null
                              ? `${row.statisticalBaseline.mape}%`
                              : "N/A"}
                          </td>
                          <td className="py-2">
                            <Badge tone={winner.tone}>{winner.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 15m All-Model Macro Comparison */}
          {macro15mComparison ? (
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111827]">
                  15-Minute Single-Step Model Benchmark (Macro Average Across Valid Folds)
                </span>
                {evaluation.walkForwardFolds && evaluation.walkForwardFolds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowPerFoldDetails((prev) => !prev)}
                    className="text-xs font-semibold text-[#6D28D9] hover:underline"
                  >
                    {showPerFoldDetails
                      ? "Hide Per-Fold Breakdown"
                      : `View All ${evaluation.walkForwardFolds.length} Chronological Folds`}
                  </button>
                ) : null}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                      <th className="py-1.5 pr-3 font-semibold">Model</th>
                      <th className="py-1.5 pr-3 font-semibold">Macro MAE</th>
                      <th className="py-1.5 pr-3 font-semibold">Macro RMSE</th>
                      <th className="py-1.5 pr-3 font-semibold">Macro MAPE</th>
                      <th className="py-1.5 font-semibold">Macro R&sup2;</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {Object.entries(macro15mComparison).map(([key, m]) => (
                      <tr key={key} className="text-[#111827]">
                        <td className="py-1.5 pr-3 font-mono font-medium">
                          {MODEL_LABELS[key] ?? key}
                        </td>
                        <td className="py-1.5 pr-3 font-mono">{m.mae ?? "N/A"}</td>
                        <td className="py-1.5 pr-3 font-mono">{m.rmse ?? "N/A"}</td>
                        <td className="py-1.5 pr-3 font-mono">
                          {m.mape !== null ? `${m.mape}%` : "N/A"}
                        </td>
                        <td className="py-1.5 font-mono">{m.r2 ?? "N/A"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {showPerFoldDetails && evaluation.walkForwardFolds ? (
                <div className="mt-3 space-y-2 border-t border-[#E5E7EB] pt-3">
                  <div className="text-xs font-semibold text-[#111827]">
                    Per-Fold Walk-Forward Chronological Results
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {evaluation.walkForwardFolds.map((fold) => {
                      const statM = fold.metrics.weighted_diurnal_trend_v1;
                      const ridgeM = fold.metrics.ridge_regression;
                      const rfM = fold.metrics.random_forest_regressor;
                      const etM = fold.metrics.extra_trees_regressor;
                      const gbrM = fold.metrics.gradient_boosting_regressor;
                      return (
                        <div
                          key={fold.foldId}
                          className={`rounded-lg border p-2.5 text-xs ${
                            fold.isValidFold
                              ? "border-[#E5E7EB] bg-[#F8FAFC]"
                              : "border-[#FDE68A] bg-[#FFFBEB]"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-semibold text-[#111827]">
                              {fold.regimeLabel}
                            </span>
                            <Badge tone={fold.isValidFold ? "low" : "moderate"}>
                              {fold.isValidFold ? "Valid Fold" : "Excluded"}
                            </Badge>
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                            Train: {fold.trainSampleCount} &middot; Val: {fold.valSampleCount}
                          </div>
                          {fold.exclusionReason ? (
                            <p className="mt-1 text-[11px] text-[#92400E]">
                              {fold.exclusionReason}
                            </p>
                          ) : null}
                          <div className="mt-1.5 space-y-0.5 font-mono text-[11px] text-[#111827]">
                            <div>
                              Baseline MAE/RMSE: {statM?.mae ?? "N/A"} / {statM?.rmse ?? "N/A"}
                            </div>
                            {ridgeM ? (
                              <div>
                                Ridge MAE/RMSE: {ridgeM.mae ?? "N/A"} / {ridgeM.rmse ?? "N/A"}
                              </div>
                            ) : null}
                            <div>
                              RF MAE/RMSE: {rfM?.mae ?? "N/A"} / {rfM?.rmse ?? "N/A"}
                            </div>
                            {etM ? (
                              <div>
                                ExtraTrees MAE/RMSE: {etM.mae ?? "N/A"} / {etM.rmse ?? "N/A"}
                              </div>
                            ) : null}
                            <div>
                              GBR MAE/RMSE: {gbrM?.mae ?? "N/A"} / {gbrM?.rmse ?? "N/A"}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Honest Limitations */}
          {evaluation.limitations && evaluation.limitations.length > 0 ? (
            <div className="text-[11px] leading-relaxed text-[#475569]">
              <span className="font-semibold text-[#111827]">
                Reported Evaluation Limitations:
              </span>{" "}
              {evaluation.limitations.join(" ")}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
