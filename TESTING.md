# Testing & Quality Assurance Policy

This document records the automated test suites, commands, and production verification layers for **TrafficPulse** (`harsha-1706/demo-project`).

---

## Automated Test Suites & Commands

| Layer | Command | Latest Verified Result (on `develop` `ceab688`) |
| --- | --- | --- |
| **Backend Unit, API, Contract & AI Tests** | `npm --prefix backend test` | **76/76 passed** across **19 suites** (`0` failed, `0` skipped; uses `node --test tests/*.test.js` with injected mocks) |
| **Python ML Pipeline Tests** | `python -m unittest discover -s ml -p "test_*.py" -v` | **3/3 passed** (data totals/provenance, chronological feature no-leakage, walk-forward CV & JSON artifact parity `< 1e-3`) |
| **Frontend AI Request Helper Tests** | `node --test apps/web/tests/ai-predictor-helpers.test.mjs` | **5/5 passed** (default omitted `startTimestamp`, whitespace handling, UTC ISO normalization, validation errors) |
| **TypeScript Typecheck** | `corepack pnpm --dir apps/web run typecheck` | **Passed** (`0` errors via `tsc --noEmit` after `next typegen`) |
| **ESLint** | `corepack pnpm --dir apps/web run lint` | **Passed** (`0` errors, `0` warnings) |
| **Next.js Production Build** | `corepack pnpm --dir apps/web run build` | **Passed** (Next.js `16.5.2` Turbopack; all 7 static routes built cleanly) |
| **GitHub Governance CI** | `.github/workflows/repo-governance.yml` | **Passed** (`Validate documentation and branch policy` — docs presence, zero committed `.env` secrets, `develop -> main` policy) |

---

## Verification Scope Across Layers

### 1. API Contract & Postman Verification
- `backend/tests/contracts.test.js` verifies all **23 endpoints** in [openapi.json](backend/docs/openapi.json) (`3.1.0`) mount on Express without 404, enforce parameter validation (`400`), and conform to uniform error envelopes.
- [TrafficPulse_Mobility_Demo_API.postman_collection.json](backend/postman/TrafficPulse_Mobility_Demo_API.postman_collection.json) provides 8 organized folders with `pm.test` assertions (covering Phases 4.1–4.7 core endpoints; the 5 Phase 11 `/api/v1/ai/*` routes are verified via `backend/tests/ai-predictor.test.js` and live HTTP checks).

### 2. Live Production Backend, Supabase & AI Verification
Verified against `https://trafficpulse-api.vercel.app/api/v1` + Supabase PostgreSQL (`bcvseouobwiuuocqgkng`):
- HTTP `200` on all 10 core GET checks (`/health`, `/health/database`, `/vehicle-categories`, `/junctions`, `/analytics/overview`, `/analytics/traffic-trends`, `/analytics/congestion`, `/analytics/turning-movements`, `/forecasts`, `/ai/model/evaluation`).
- `POST /api/v1/ai/predict` (`persist: false`, omitted `startTimestamp`) returned **HTTP `200` across all 10 junctions**, resolving per-junction origins (`TP-CBD-02` at `03:00Z`, 9 junctions at `02:00Z`), retaining `isSimulationData: true` and `isPredicted: true`, and creating zero DB writes.
- Verified explicit valid origin (`200`), stale origin rejection (`400 STALE_HISTORICAL_DATA`), statistical `/forecasts` isolation (`weighted_diurnal_trend_v1`), and deterministic fallback explanation (`provider: "deterministic_analytics"`, `llmUsed: false`).
- *Limitation:* Live Google Gemini / Groq API calls were not tested against a real API key in production (`GEMINI_API_KEY`/`GROQ_API_KEY` unset; `HTTP 429` & `200` paths are unit-tested with mocked `fetch` in `backend/tests/ai-predictor.test.js`).

### 3. Live Production Browser, Responsive & Security QA
Verified in headless Microsoft Edge CDP directly against `https://trafficpulse-web.vercel.app`:
- All **7 routes** (`/`, `/dashboard`, `/junctions`, `/analytics`, `/turning-patterns`, `/forecasting`, `/simulation`) loaded live HTTPS API data (`99` live HTTPS requests, `0` failed requests, `0` `localhost:5000` requests, `0` console/page/hydration errors).
- Verified interactive Leaflet maps (`10` markers + keyboard pills), Congestion Watchlist selection, AI Predictor `Auto` & `Midpoint` flows, and `4x` read-only simulation `Play`/`Pause`/`Reset`.
- Verified **1440px**, **1024px**, and **390px** viewports (plus mobile drawer) with `<= 2px` horizontal overflow.
- Scanned all `14` production frontend JS chunks for `secretHits: 0`, confirmed CORS permits `https://trafficpulse-web.vercel.app` and rejects untrusted origins (`null`), and confirmed RLS enabled across all 7 Supabase tables.
