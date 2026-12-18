import type { AiPredictRequest } from "@/types/api";

export interface BuildAiPredictRequestInput {
  junctionId: string;
  scenarioId?: string;
  startTimestampInput?: string;
  horizonMinutes: 15 | 30 | 60 | 120;
  persist: boolean;
  includeExplanation?: boolean;
}

export interface AiPredictValidationError {
  code: string;
  message: string;
}

export type BuildAiPredictRequestResult =
  | { ok: true; payload: AiPredictRequest }
  | { ok: false; error: AiPredictValidationError };

/**
 * Builds the `POST /api/v1/ai/predict` request payload.
 *
 * When `startTimestampInput` is blank, `startTimestamp` is intentionally omitted
 * so the backend resolves the latest completed observation per selected junction
 * instead of substituting a global dataset end timestamp across all junctions.
 */
export function buildAiPredictRequest({
  junctionId,
  scenarioId,
  startTimestampInput = "",
  horizonMinutes,
  persist,
  includeExplanation = true,
}: BuildAiPredictRequestInput): BuildAiPredictRequestResult {
  const trimmedJunctionId = junctionId.trim();
  if (!trimmedJunctionId) {
    return {
      ok: false,
      error: {
        code: "MISSING_JUNCTION_ID",
        message: "Select an active junction before running AI traffic prediction.",
      },
    };
  }

  const trimmedStart = startTimestampInput.trim();
  let normalizedStartTimestamp: string | undefined;

  if (trimmedStart.length > 0) {
    const parsedMs = Date.parse(trimmedStart);
    if (Number.isNaN(parsedMs)) {
      return {
        ok: false,
        error: {
          code: "INVALID_START_TIMESTAMP",
          message:
            "Enter a valid UTC ISO-8601 timestamp (e.g. 2026-12-18T02:00:00.000Z), or leave blank for auto latest junction observation.",
        },
      };
    }
    normalizedStartTimestamp = new Date(parsedMs).toISOString();
  }

  const trimmedScenarioId = scenarioId?.trim();

  const payload: AiPredictRequest = {
    junctionId: trimmedJunctionId,
    ...(trimmedScenarioId ? { scenarioId: trimmedScenarioId } : {}),
    ...(normalizedStartTimestamp ? { startTimestamp: normalizedStartTimestamp } : {}),
    horizonMinutes,
    intervalMinutes: 15,
    persist,
    includeExplanation,
  };

  return { ok: true, payload };
}
