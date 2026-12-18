# System Architecture

> **Status:** Integrated & Deployed to Production (`develop` commit `ceab688965e773ad6b7af1900fb0291bbc8f0223` + documentation updates).
> **Live Production:** Frontend https://trafficpulse-web.vercel.app · Backend API https://trafficpulse-api.vercel.app

## Overview

**TrafficPulse** is an independent **Mobility Tech** web platform delivering junction-level traffic visualization, historical IST analytics, synthetic demand simulation, statistical short-term forecasting, experimental ML traffic prediction, and grounded AI-assisted explanations.

- **Inspiration & Independence:** Inspired by the Bengaluru Mobility Challenge 2024; this is an independent Team **TRINETRA-X** demo for **YUGMORA '26** and is not affiliated with real Bengaluru traffic authorities.
- **Data Transparency:** All stored observations (`is_simulated = true`, `data_source = 'simulated'`) and predictions (`is_predicted = true`, `is_simulated_basis = true`) use synthetic 15-minute data. TrafficPulse does **not** process live CCTV video or represent real-world traffic sensor accuracy.

---

## Implemented Technology Stack

| Layer | Technology & Verified Version | Responsibility |
| --- | --- | --- |
| **Frontend UI** | Next.js `16.5.2` (Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3` | 7 App Router pages, client REST calls, responsive Control Tower UI |
| **Maps & Charts** | Leaflet `1.9.4` + OpenStreetMap tiles, Recharts `3.11.3`, Framer Motion `15.0.3` | Interactive corridor node maps, time-series, confidence bands, horizontal proportional bars |
| **Backend REST API** | Node.js (v24 verified), Express `4.21.2`, `helmet` `8.0.0`, `cors` `2.8.5` | Modular HTTP controllers, input validation, analytics/forecasting/AI services |
| **Database Client** | `@supabase/supabase-js` `2.120.1` | Server-side privileged Supabase connectivity (`service_role` only on backend) |
| **Database** | Supabase PostgreSQL (`bcvseouobwiuuocqgkng`) | 7 relational tables, 4 migrations, 8 PostgreSQL RPCs, Row Level Security |
| **ML & AI Pipeline** | Python 3 stdlib (`ml/pure_ml.py`), Ridge Regression JSON artifact, Node.js inference (`backend/src/ai/`) | Offline walk-forward CV training + fast in-process Node.js inference + grounded fallback explainer |
| **Deployment & CI** | Vercel (`Hobby` Free: `trafficpulse-web`, `trafficpulse-api`), GitHub Actions | Zero-budget HTTPS hosting + repository governance workflow |

---

## System Topology & Data Flow

```text
Browser (Next.js App Router @ https://trafficpulse-web.vercel.app)
   │  HTTPS REST JSON via NEXT_PUBLIC_API_BASE_URL
   ▼
Express REST API @ https://trafficpulse-api.vercel.app (backend/api/index.js)
   ├── Routes -> Controllers -> Services -> Repositories
   ├── Simulation Engine (deterministic FNV-1a/Mulberry32 + PCU & turning splits)
   ├── Analytics Service (delegates UTC bucketing & partial-bucket guards to Postgres RPCs)
   ├── Statistical Forecast Baseline (weighted_diurnal_trend_v1)
   ├── Experimental ML Predictor (traffic_ml_model_v1.json Ridge Regression in-process)
   ├── Grounded AI Explainer (deterministic_analytics fallback; optional server GEMINI/GROQ key)
   │
   │  SUPABASE_SERVICE_ROLE_KEY (server-side environment only)
   ▼
Supabase PostgreSQL Free (https://bcvseouobwiuuocqgkng.supabase.co)
   ├── 7 tables with RLS ENABLE ROW LEVEL SECURITY (default-deny for anon/authenticated)
   └── 8 SECURITY INVOKER RPC functions (2 atomic batch-write + 6 read-only analytics) granted strictly to service_role
```

---

## Component Boundaries

1. **Frontend Client (`apps/web/`, `nihal-frontend`)**
   - Routes: `/`, `/dashboard`, `/junctions`, `/analytics`, `/turning-patterns`, `/forecasting`, `/simulation`.
   - Consumes Express REST APIs exclusively via `src/lib/api-client.ts` and `src/lib/use-api-resource.ts`.
   - Never connects directly to Supabase and never holds `SUPABASE_SERVICE_ROLE_KEY` or LLM API keys.
2. **Backend REST API (`backend/`, `harsha-backend`)**
   - Runs persistently via `src/server.js` (local/Render compatible) and serverlessly on Vercel via `api/index.js` + `vercel.json` (`includeFiles: "src/ai/artifacts/**"`).
   - Enforces strict CORS (`CORS_ORIGIN=https://trafficpulse-web.vercel.app` in production), sanitized `503` DB errors, UUID/date/horizon validation, and model-name separation (`weighted_diurnal_trend_v1` vs `traffic_ml_model_v1`) in `traffic_forecasts`.
3. **Database Layer (`supabase/`, `harsha-database`)**
   - Schema defined across [20261217000100..400 migrations](supabase/migrations/): 7 relational tables + 7 seeded vehicle categories (`seed.sql`) + 8 `SECURITY INVOKER` RPC functions (`insert_simulated_observations_batch`, 6 `get_analytics_*` aggregation RPCs, and `insert_forecasts_batch`).
4. **ML & AI Explanation Module (`ml/` & `backend/src/ai/`, `vishwa-ml-llm-automation`)**
   - Offline training compares Ridge Regression, Random Forest, Extra Trees, and Gradient Boosting across a 5-fold expanding-window chronological CV using `32` temporal, static junction, and lag features (`delta_from_wavg_8` target).
   - Node inference (`ml-predictor.js`) omits `startTimestamp` by default to auto-resolve each junction's latest completed interval and guards against stale gaps (`> 30` minutes → `400 STALE_HISTORICAL_DATA`).
   - Grounded explainer (`llm-explainer.js`) summarizes computed ML outputs without inventing counts; operates in `deterministic_analytics` (`₹0`) fallback when `GEMINI_API_KEY` and `GROQ_API_KEY` are absent or rate-limited.
