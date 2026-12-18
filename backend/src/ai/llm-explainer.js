/**
 * Grounded AI/LLM Explanation Service for TrafficPulse AI Traffic Predictor.
 *
 * Design guarantees:
 * - Never fabricates traffic numbers: receives pre-computed ML prediction analytics.
 * - Keeps all API credentials strictly server-side (env vars only).
 * - Supports zero-budget free-tier providers (Google Gemini API or Groq API) with
 *   strict timeouts and automatic fallback to deterministic structured analytics
 *   whenever no provider key is configured or a provider is rate-limited/unavailable.
 */

const DEFAULT_TIMEOUT_MS = 8000;

function formatIstWindow(isoStart, isoEnd) {
  const fmt = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const startLabel = fmt.format(new Date(isoStart));
  if (!isoEnd) return `${startLabel} IST`;
  const endLabel = fmt.format(new Date(isoEnd));
  return `${startLabel}–${endLabel} IST`;
}

/**
 * Builds deterministic, grounded traffic explanation bullets from structured ML analytics.
 * Used both as standalone zero-dependency explanation and as fallback when LLM providers
 * are unconfigured or unavailable.
 *
 * @param {Record<string, any>} analytics
 */
export function buildDeterministicExplanation(analytics) {
  const {
    junctionName,
    junctionCode,
    predictionHorizon,
    trend,
    peakInterval,
    dominantCategories = [],
    historicalComparison,
    highCongestionIntervals = [],
    comparativeJunctionNote,
    modelName,
  } = analytics;

  const subject = junctionName
    ? `${junctionName}${junctionCode ? ` (${junctionCode})` : ''}`
    : 'the selected junction';

  const trendDir = trend?.direction ?? 'stable';
  const trendPct = typeof trend?.percentChange === 'number' ? Math.abs(trend.percentChange).toFixed(1) : '0.0';
  const avgPred = trend?.averagePredictedVehicles ?? 0;
  const recentAvg = historicalComparison?.recentAverageVehicles ?? null;

  let trendSentence;
  if (trendDir === 'increasing') {
    trendSentence = `Predicted traffic at ${subject} shows an upward trend (+${trendPct}% across the ${predictionHorizon}-minute horizon, averaging ${avgPred} vehicles per 15-min interval), driven by time-of-day diurnal demand progression and recent momentum in lag features.`;
  } else if (trendDir === 'decreasing') {
    trendSentence = `Predicted traffic at ${subject} shows a downward trend (-${trendPct}% across the ${predictionHorizon}-minute horizon, averaging ${avgPred} vehicles per 15-min interval), reflecting easing post-peak or off-peak synthetic demand.`;
  } else {
    trendSentence = `Predicted traffic at ${subject} remains relatively stable (${trendPct}% change across the ${predictionHorizon}-minute horizon, averaging ${avgPred} vehicles per 15-min interval).`;
  }

  let comparisonSentence =
    'Historical comparison baseline is derived from completed prior 15-minute synthetic intervals.';
  if (recentAvg !== null) {
    const delta = avgPred - recentAvg;
    const sign = delta >= 0 ? '+' : '';
    comparisonSentence = `Compared with the recent historical average of ${recentAvg} vehicles/interval, the ML forecast differs by ${sign}${delta.toFixed(1)} vehicles/interval.`;
  }

  let categorySentence = 'Vehicle category distribution reflects the junction demand profile.';
  if (dominantCategories.length > 0) {
    const topTwo = dominantCategories
      .slice(0, 2)
      .map((c) => `${c.categoryName} (${c.sharePct.toFixed(1)}%)`)
      .join(' and ');
    categorySentence = `${topTwo} account for the largest share of predicted volume.`;
  }

  let peakSentence = 'No high or severe congestion intervals are flagged in this horizon.';
  if (peakInterval) {
    const windowLabel = formatIstWindow(peakInterval.timestamp, peakInterval.intervalEnd);
    peakSentence = `Peak predicted load occurs around ${windowLabel} with ${peakInterval.predictedVehicleCount} vehicles (${peakInterval.predictedPCU} PCU, congestion level: ${peakInterval.congestionLevel}).`;
  }

  let monitoringSentence = 'Standard monitoring applies across all predicted intervals.';
  if (highCongestionIntervals.length > 0) {
    const labels = highCongestionIntervals
      .slice(0, 3)
      .map((item) => formatIstWindow(item.timestamp, item.intervalEnd))
      .join(', ');
    monitoringSentence = `Closer monitoring is recommended for ${labels} where predicted congestion reaches High or Severe levels.`;
  }

  const bullets = [
    trendSentence,
    comparisonSentence,
    categorySentence,
    peakSentence,
    monitoringSentence,
  ];
  if (comparativeJunctionNote) {
    bullets.push(comparativeJunctionNote);
  }

  const summary = `${trendSentence} ${peakSentence} ${categorySentence} (Grounded in ${modelName} predictions on synthetic historical observations.)`;

  return {
    summary,
    highlights: bullets,
    provider: 'deterministic_analytics',
    mode: 'structured_analytics_fallback',
    llmUsed: false,
    isSimulationData: true,
  };
}

function buildGroundedPrompt(analytics) {
  const safePayload = JSON.stringify(analytics, null, 2);
  return [
    'You are a traffic operations analyst explaining ML traffic predictions for TrafficPulse.',
    'STRICT RULES:',
    '1. Use ONLY the numbers, timestamps, junction names, categories, and congestion levels provided in the JSON below.',
    '2. Do NOT invent, extrapolate, or modify any traffic counts, PCU values, percentages, or timestamps.',
    '3. Explicitly note that the predictions are based on synthetic historical observations.',
    '4. Write 1 concise summary paragraph (3-4 sentences) followed by 4 short bullet points covering: why traffic is changing, dominant vehicle categories, intervals needing closer monitoring, and comparison with historical traffic.',
    '',
    'ANALYTICS JSON:',
    safePayload,
  ].join('\n');
}

function parseLlmTextToStructure(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bullets = [];
  const prose = [];
  for (const line of lines) {
    if (/^[-*•]\s+/.test(line)) {
      bullets.push(line.replace(/^[-*•]\s+/, '').trim());
    } else {
      prose.push(line);
    }
  }
  return {
    summary: prose.join(' ') || bullets[0] || rawText.trim(),
    highlights: bullets.length > 0 ? bullets : prose.slice(0, 4),
  };
}

async function callGeminiFreeTier(prompt, apiKey, timeoutMs, fetchImpl) {
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 450,
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
    const payload = await res.json();
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== 'string') {
      throw new Error('Empty Gemini response');
    }
    return { text, provider: 'google_gemini_free_tier', model };
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqFreeTier(prompt, apiKey, timeoutMs, fetchImpl) {
  const model = process.env.GROQ_MODEL?.trim() || 'llama-3.1-8b-instant';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 450,
        messages: [
          {
            role: 'system',
            content: 'Explain traffic ML outputs strictly using provided JSON numbers.',
          },
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Groq HTTP ${res.status}`);
    }
    const payload = await res.json();
    const text = payload?.choices?.[0]?.message?.content;
    if (!text || typeof text !== 'string') {
      throw new Error('Empty Groq response');
    }
    return { text, provider: 'groq_free_tier', model };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Generates an AI explanation grounded in computed prediction analytics.
 * Falls back cleanly to deterministic structured analytics if no free-tier LLM
 * key is configured or the provider fails/times out.
 *
 * @param {Record<string, any>} analytics
 * @param {{ env?: Record<string, string | undefined>, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function generateGroundedExplanation(analytics, options = {}) {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const requestedProvider = (env.AI_EXPLANATION_PROVIDER || 'auto').trim().toLowerCase();

  const geminiKey = (env.GEMINI_API_KEY || '').trim();
  const groqKey = (env.GROQ_API_KEY || '').trim();

  if (requestedProvider === 'none' || (!geminiKey && !groqKey)) {
    return {
      ...buildDeterministicExplanation(analytics),
      fallbackReason:
        requestedProvider === 'none'
          ? 'LLM disabled by AI_EXPLANATION_PROVIDER=none'
          : 'No free-tier LLM API key configured on backend; using deterministic analytics explanation.',
    };
  }

  const prompt = buildGroundedPrompt(analytics);
  const attempts = [];
  if ((requestedProvider === 'auto' || requestedProvider === 'gemini') && geminiKey) {
    attempts.push(() => callGeminiFreeTier(prompt, geminiKey, timeoutMs, fetchImpl));
  }
  if ((requestedProvider === 'auto' || requestedProvider === 'groq') && groqKey) {
    attempts.push(() => callGroqFreeTier(prompt, groqKey, timeoutMs, fetchImpl));
  }

  let lastErrorMessage = 'No matching LLM provider configured.';
  for (const runAttempt of attempts) {
    try {
      const result = await runAttempt();
      const parsed = parseLlmTextToStructure(result.text);
      return {
        summary: parsed.summary,
        highlights: parsed.highlights,
        provider: result.provider,
        llmModel: result.model,
        mode: 'llm_grounded',
        llmUsed: true,
        isSimulationData: true,
      };
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : 'Provider request failed';
    }
  }

  return {
    ...buildDeterministicExplanation(analytics),
    fallbackReason: `LLM provider unavailable (${lastErrorMessage}); returned deterministic analytics explanation.`,
  };
}
