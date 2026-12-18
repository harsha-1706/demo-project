import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAiPredictRequest } from "../src/lib/ai-predictor-helpers.ts";

describe("AI Predictor Request Builder", () => {
  it("omits startTimestamp by default so the backend resolves each junction's latest observation", () => {
    const result = buildAiPredictRequest({
      junctionId: "295ea026-5a87-4a0c-8497-5fcf3ce59e9d",
      scenarioId: "a17544d1-b82d-4686-b246-76c3166fd4e9",
      startTimestampInput: "",
      horizonMinutes: 60,
      persist: false,
      includeExplanation: true,
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal("startTimestamp" in result.payload, false);
    assert.equal(result.payload.junctionId, "295ea026-5a87-4a0c-8497-5fcf3ce59e9d");
    assert.equal(result.payload.scenarioId, "a17544d1-b82d-4686-b246-76c3166fd4e9");
    assert.equal(result.payload.horizonMinutes, 60);
    assert.equal(result.payload.intervalMinutes, 15);
    assert.equal(result.payload.persist, false);
    assert.equal(result.payload.includeExplanation, true);
  });

  it("omits startTimestamp when input contains whitespace only instead of falling back globally", () => {
    const result = buildAiPredictRequest({
      junctionId: "0c08b97c-1380-4d4a-8800-f944f1949fe1",
      startTimestampInput: "   ",
      horizonMinutes: 30,
      persist: false,
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal("startTimestamp" in result.payload, false);
  });

  it("preserves and normalizes an explicit valid historical UTC timestamp", () => {
    const result = buildAiPredictRequest({
      junctionId: "295ea026-5a87-4a0c-8497-5fcf3ce59e9d",
      startTimestampInput: "2026-12-17T12:00:00Z",
      horizonMinutes: 120,
      persist: false,
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.payload.startTimestamp, "2026-12-17T12:00:00.000Z");
    assert.equal(result.payload.horizonMinutes, 120);
  });

  it("returns an actionable validation error for malformed timestamp input", () => {
    const result = buildAiPredictRequest({
      junctionId: "295ea026-5a87-4a0c-8497-5fcf3ce59e9d",
      startTimestampInput: "not-a-valid-iso-time",
      horizonMinutes: 60,
      persist: false,
    });

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, "INVALID_START_TIMESTAMP");
    assert.ok(result.error.message.includes("ISO-8601"));
  });

  it("requires a selected junctionId before sending requests", () => {
    const result = buildAiPredictRequest({
      junctionId: " ",
      horizonMinutes: 60,
      persist: false,
    });

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, "MISSING_JUNCTION_ID");
  });
});
