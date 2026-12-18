# TrafficPulse — Technical Specification Addendum & Hackathon Handover

**Project:** TrafficPulse (`harsha-1706/demo-project`)  
**Team:** TRINETRA-X · **Event:** YUGMORA '26 · **Track:** Mobility Tech  
**Verified Production Release (`develop`):** `ceab688965e773ad6b7af1900fb0291bbc8f0223`  
**Frontend URL:** https://trafficpulse-web.vercel.app  
**Backend API URL:** https://trafficpulse-api.vercel.app (`API Base: https://trafficpulse-api.vercel.app/api/v1`)

> **Audit Note on Referenced External Documents:** The previously referenced external specification files (`01_Problem_Statement.pdf`, `02_Software_Requirements_Specification.pdf`, `03_System_Design_Document.pdf`, `04_Test_Plan_Document.pdf`, and `NEXTERAS_COMPLETE_END_TO_END_TECH_STACK.md`) are not stored inside this repository workspace (`e:/Projects/Demo_project`). This document consolidates the verified final baseline across those domains directly from implemented code, SQL migrations, OpenAPI contracts, test suites, and live production checks without altering historical specs.

---

## 1. Problem Statement & Mobility Tech Context
Urban corridor planning suffers from fragmented visibility across multi-class traffic fleets (two-wheelers, three-wheelers, cars, buses, LCVs, trucks, bicycles), turning movement bottlenecks, and short-term congestion shifts (`15–120` minutes). TrafficPulse provides an integrated, low-cost Mobility Tech dashboard, simulation engine, statistical baseline forecaster, and experimental ML traffic predictor inspired by the **Bengaluru Mobility Challenge 2024**.

**Explicit Scope Boundary:** TrafficPulse operates on **synthetic** 15-minute traffic observations and baseline/ML predictions (`isSimulated: true`, `isPredicted: true`, `isSimulationData: true`). It does **not** run CCTV computer vision or ingest live Bengaluru authority sensor feeds.

---

## 2. Implemented vs. Deferred Scope Matrix (SRS Addendum)

| Capability | Status | Implementation Notes |
| --- | --- | --- |
| 10-junction synthetic corridor network & 7 PCU-weighted vehicle categories | **Implemented** | `junctions`, `vehicle_categories` (`seed.sql` + `init-demo-network.js`) |
| Deterministic 15-min traffic simulator with IST diurnal curves & turning splits | **Implemented** | `POST /api/v1/simulation/generate` + PostgreSQL atomic RPC (`409` duplicate guard) |
| Read-only historical analytics, peak-hour & period comparison, heatmap | **Implemented** | `/analytics` + 6 PostgreSQL analytics RPCs |
| Directional turning movement analysis (`left`, `straight`, `right`) | **Implemented** | `/turning-patterns` + SVG intersection diagram |
| Statistical short-term forecasting (`15/30/60/120m`) + MAE/RMSE/MAPE | **Implemented** | `weighted_diurnal_trend_v1` in `forecast.service.js` |
| Offline Python ML trainer (`Ridge Regression`) + Node.js in-process inference | **Implemented** | `ml/` + `backend/src/ai/` (`traffic_ml_model_v1.json`) + `AiTrafficPredictorPanel.tsx` |
| Grounded AI explanations with zero-cost deterministic fallback | **Implemented** | `llm-explainer.js` (`deterministic_analytics`; optional `GEMINI_API_KEY` / `GROQ_API_KEY`) |
| Interactive Leaflet + OpenStreetMap corridor explorer & watchlist | **Implemented** | `CorridorLeafletMap.tsx` across dashboard views |
| Live CCTV computer vision / real Bengaluru traffic ingestion | **Deferred / Out of Scope** | Explicitly excluded; synthetic schema remains extensible for real feeds (`is_simulated = false`) |
| Multi-week / seasonal ML training & live cloud LLM API key in production | **Deferred / Optional** | Current training window is 24h synthetic (`960` baseline rows); no paid/live LLM key active |

---

## 3. Complete Verified End-to-End Tech Stack
- **Frontend (`apps/web`):** Next.js `16.5.2` (Turbopack App Router), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, Leaflet `1.9.4`, Recharts `3.11.3`, Framer Motion `15.0.3`, Lucide React `1.93.0`, `pnpm` `12.29.0`.
- **Backend (`backend`):** Node.js (v20+, verified `v24.21.0`), Express `4.21.2`, `@supabase/supabase-js` `2.120.1`, `helmet` `8.0.0`, `cors` `2.8.5`, `dotenv` `16.4.7`, OpenAPI `3.1.0`.
- **Database (`supabase`):** Supabase PostgreSQL (`bcvseouobwiuuocqgkng`), `4` SQL migrations, `7` relational tables with Row Level Security (`ENABLE ROW LEVEL SECURITY`) + `8` `service_role`-only `SECURITY INVOKER` RPC functions (`1` simulation batch write, `6` read-only analytics aggregations, `1` forecast batch write).
- **ML Pipeline (`ml` & `backend/src/ai`):** Python 3 stdlib offline trainer (`ml/pure_ml.py`), `32`-feature engineering, Ridge Regression artifact (`traffic_ml_model_v1.json`), synchronous JS inference.
- **Hosting & CI (`₹0` Total Budget):** Vercel Hobby Free (`trafficpulse-web`, `trafficpulse-api`), Supabase Free, GitHub Free + Actions CI.

---

## 4. Database, API & ML Design Summary
- **Database:** See [DATABASE_DESIGN.md](../DATABASE_DESIGN.md) and [supabase/README.md](../supabase/README.md) for table schemas (`junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, `traffic_forecasts`) and uniqueness/RLS rules.
- **Backend API:** `23` endpoints documented in [openapi.json](../backend/docs/openapi.json) and [FRONTEND_INTEGRATION_GUIDE.md](../backend/docs/FRONTEND_INTEGRATION_GUIDE.md); statistical forecasts (`weighted_diurnal_trend_v1`) and ML predictions (`traffic_ml_model_v1`) remain isolated via `model_name`.
- **ML & AI Runtime:** Omitting `startTimestamp` resolves the latest completed observation per junction (`TP-CBD-02` at `03:00Z`, 9 junctions at `02:00Z`), preserving `MAX_ORIGIN_GAP_MINUTES = 30` (`400 STALE_HISTORICAL_DATA`). `llm-explainer.js` runs in `deterministic_analytics` (`₹0`) fallback when no server LLM key is set.

---

## 5. Automated & Production Verification Summary
- **Automated Suites (on `develop` `ceab688`):** Backend `76/76` (`19` suites), Python ML `3/3`, Frontend AI helper `5/5`, TypeScript `0` errors, ESLint `0` errors/warnings, Next.js build OK, GitHub governance CI passing.
- **Live Production Verification (`trafficpulse-web` & `trafficpulse-api`):**
  - All 10 core GET endpoints HTTP `200`, `connected: true`, `7` vehicle categories, `10` active junctions.
  - Default omitted-origin `POST /api/v1/ai/predict` passed **10/10 junctions** (`200 OK`), `400 STALE_HISTORICAL_DATA` verified, `deterministic_analytics` explanation verified, zero unintended forecast DB writes (`20` rows unchanged).
  - Headless Edge browser QA verified all 7 routes (`99` live HTTPS calls, `0` failures, `0` localhost calls, `0` console/hydration errors) at `1440px`, `1024px`, and `390px` (`<= 2px` overflow), CORS restriction, and `0` secrets across 14 JS bundles.

---

## 6. Hackathon Demo Guide (3-Minute Flow) & Judge Q&A
1. **0:00–0:35 (`/`):** Introduce TrafficPulse, highlight `"Live Backend Connected"`, and state the synthetic Bengaluru-inspired scope upfront.
2. **0:35–1:15 (`/dashboard`):** Filter a hotspot via the Leaflet map or `Congestion Watchlist`, show PCU-weighted fleet share, and reset with `"Show All Nodes"`.
3. **1:15–1:55 (`/analytics`, `/turning-patterns`):** Show IST peak-hour heatmap and intersection turning schematic.
4. **1:55–2:35 (`/forecasting`):** Click **"Run AI Predict"** directly (Auto origin), inspect the Observed vs. ML Predicted chart + uncertainty band + Grounded Explanation + Walk-Forward Benchmark table.
5. **2:35–3:00 (`/simulation`):** Play `4x` timeline playback (read-only) and summarize the RLS-protected ₹0 Vercel + Supabase architecture.

**Recovery:** If cloud access is disrupted, follow [DEPLOYMENT.md](../DEPLOYMENT.md) to run Express (`:5000`) and Next.js (`:3100`) locally.
