# TrafficPulse — ML Forecasting & AI Explanation Branch (`vishwa-ml-llm-automation`)

**TrafficPulse** is an independent **Mobility Tech** traffic analytics, simulation, statistical forecasting, ML prediction, and AI-assisted explanation platform built by Team **TRINETRA-X** (YUGMORA '26), inspired by the Bengaluru Mobility Challenge 2024.

> **Branch Scope (`vishwa-ml-llm-automation`):** Contains the complete AI/ML prediction and grounded explanation module integrated onto `develop` via PR #7, alongside the full database, backend, Next.js frontend, and Vercel deployment baseline.

## Live Production URLs (Deployed from `develop`)
- **Frontend:** https://trafficpulse-web.vercel.app
- **Backend API:** https://trafficpulse-api.vercel.app
- **AI Model Evaluation:** https://trafficpulse-api.vercel.app/api/v1/ai/model/evaluation

## AI & ML Capabilities Implemented on This Branch
- **Offline Training & Chronological CV (`ml/`):** Pure Python 3.10+ pipeline (`ml/train_and_evaluate.py`, `ml/pure_ml.py`, `ml/features.py`, `ml/data_loader.py`) evaluating Ridge Regression, Random Forest, Extra Trees, and Gradient Boosting across a 5-fold expanding-window walk-forward CV (`3` valid regime folds, `2` cold-start excluded folds) over synthetic 24h traffic (`960` intervals across `10` junctions) predicting residual delta (`total_vehicles - wavg_8_vehicles`).
- **Serialized Artifact & In-Process Node Inference (`backend/src/ai/`):** Exports the selected **Ridge Regression** artifact ([traffic_ml_model_v1.json](backend/src/ai/artifacts/traffic_ml_model_v1.json), `32` features, `17.7 KB`) and executes zero-latency inference directly in Express (`ml-predictor.js`, `feature-engineering.js`)—bundled for Vercel via `backend/vercel.json`.
- **Per-Junction Origin & Freshness Guard:** Omitting `startTimestamp` resolves the latest completed observation separately for each junction (`MAX_ORIGIN_GAP_MINUTES = 30`); stale explicit origins fail cleanly with `400 STALE_HISTORICAL_DATA`, and ML forecasts isolate cleanly from statistical `weighted_diurnal_trend_v1` endpoints via `model_name`.
- **Grounded AI Explanations (`backend/src/ai/llm-explainer.js`):** Sends only computed ML `analyticsSummary` metrics (never invents traffic numbers). Supports optional free-tier `GEMINI_API_KEY` or `GROQ_API_KEY` server-side with automatic fallback to `deterministic_analytics` (`mode: "structured_analytics_fallback"`) when unconfigured or rate-limited.
- **Frontend Integration (`apps/web/src/components/forecasting/AiTrafficPredictorPanel.tsx`):** Integrated on `/forecasting` with junction selector, `15/30/60/120m` horizons, `Auto` / `Midpoint` origin controls, Observed vs. ML Predicted timeline + uncertainty band, 7-class predicted split, and Walk-Forward Model Evaluation table.

## Implemented AI REST Endpoints (`/api/v1/ai`)
- `POST /api/v1/ai/predict` — Runs single- or multi-junction ML inference (`persist: false` default) with grounded explanation
- `GET /api/v1/ai/predictions` — Lists stored ML forecast rows (`traffic_ml_model_v1`)
- `GET /api/v1/ai/predictions/:junctionId` — Fetches stored ML rows or runs on-demand inference
- `GET /api/v1/ai/model/evaluation` — Serves chronological evaluation benchmarks and limitations
- `POST /api/v1/ai/explain` — Generates grounded narrative highlights from structured analytics

## Setup & Test Verification
```bash
# Offline ML unit & pipeline tests (Python 3.10+ stdlib only)
python -m unittest discover -s ml -p "test_*.py" -v

# Backend unit, contract (23 routes), and AI tests (76 tests)
npm --prefix backend test

# Frontend AI helper tests (5 tests), typecheck, lint, and build
node --test apps/web/tests/ai-predictor-helpers.test.mjs
corepack pnpm --dir apps/web run typecheck
corepack pnpm --dir apps/web run lint
corepack pnpm --dir apps/web run build
```

## Known Limitations & Data Provenance
- Trained and evaluated exclusively on **synthetic** 24h demo traffic (`isSimulationData: true`, `isPredicted: true`); does not model multi-day, weekday/weekend, seasonal, or live Bengaluru CCTV traffic.
- Current Vercel production deployment runs with deterministic grounded fallback (`llmUsed: false`) at ₹0 until an optional server-side `GEMINI_API_KEY` or `GROQ_API_KEY` is configured.

## Documentation Links
- [ml/README.md](ml/README.md) — ML training pipeline and evaluation methodology
- [backend/README.md](backend/README.md) | [DEPLOYMENT.md](DEPLOYMENT.md) | [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | [CONTRIBUTING.md](CONTRIBUTING.md)
