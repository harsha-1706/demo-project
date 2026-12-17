# TrafficPulse Backend

Modular **Node.js + Express.js** REST API backend for **TrafficPulse** (an independent Mobility Tech traffic analytics demo inspired by the Bengaluru Mobility Challenge 2024).

> **Current Phase (4.7 — API Contract Verification, Postman Collection & Integration Readiness):**
> Documents and verifies all 18 implemented REST endpoints with an OpenAPI 3.1 specification ([openapi.json](docs/openapi.json)), Postman collection & environment ([TrafficPulse_Mobility_Demo_API.postman_collection.json](postman/TrafficPulse_Mobility_Demo_API.postman_collection.json)), and Frontend Integration Guide ([FRONTEND_INTEGRATION_GUIDE.md](docs/FRONTEND_INTEGRATION_GUIDE.md)). **Frontend UI and advanced ML are deferred to subsequent phases.**

---

## Architecture & Directory Structure

```text
backend/
  package.json
  package-lock.json
  .env.example
  README.md
  docs/
    FRONTEND_INTEGRATION_GUIDE.md
    openapi.json
  postman/
    TrafficPulse_Local.postman_environment.example.json
    TrafficPulse_Mobility_Demo_API.postman_collection.json
  src/
    app.js
    server.js
    config/
      env.js
      supabase.js
    controllers/
      analytics.controller.js
      forecast.controller.js
      health.controller.js
      junction.controller.js
      simulation.controller.js
      vehicle-category.controller.js
    repositories/
      analytics.repository.js
      forecast.repository.js
      junction.repository.js
      simulation.repository.js
      vehicle-category.repository.js
    routes/
      analytics.routes.js
      forecast.routes.js
      health.routes.js
      junction.routes.js
      simulation.routes.js
      vehicle-category.routes.js
    services/
      analytics.service.js
      database-health.service.js
      forecast.service.js
      junction.service.js
      simulation.service.js
      vehicle-category.service.js
    forecasting/
      forecast-engine.js
      forecast-patterns.js
    simulation/
      demo-network.js
      init-demo-network.js
      traffic-generator.js
      traffic-patterns.js
    middleware/
      error.middleware.js
      not-found.middleware.js
    utils/
      errors.js
  tests/
    analytics.test.js
    contracts.test.js
    env.test.js
    forecasts.test.js
    health.test.js
    junctions.test.js
    simulation.test.js
    supabase.test.js
    vehicle-categories.test.js
```

---

## Prerequisites & Startup

- **Node.js:** v20+ recommended (verified with Node.js `v24.21.0`)
- **Supabase Project:** TrafficPulse `demo-project` (`https://bcvseouobwiuuocqgkng.supabase.co`)

Install dependencies and configure local `backend/.env` (never commit `.env` or share secrets):

```bash
npm --prefix backend install
npm --prefix backend start
```

---

## Safe Demo Network & Scenario Initialization

To idempotently populate the **10 demo junctions** and **1 default simulation scenario** without touching existing observations or truncating tables:

```bash
npm --prefix backend run init:demo
```

- Upserts junctions on unique `code` (`TP-ORR-01` .. `TP-WST-01`) across 5 synthetic corridors (`flyover_interchange`, `signalized_4way`, `signalized_3way`, `roundabout`, 4–8 lanes, `2000–4500` PCU/hr capacity).
- Ensures default scenario `tp-sim-weekday-typical-v1` exists without violating `uq_simulation_scenarios_single_default`.
- **Disclaimer:** All junctions, coordinates, capacities, and generated counts are synthetic demo fixtures for testing and visualization only—never official Bengaluru traffic measurements.

---

## Simulation Model & Data Integrity

- **Deterministic Reproducibility:** Seeded FNV-1a + Mulberry32 PRNG keyed by `(seed, scenarioCode, junctionCode, intervalStart)` generates consistent, realistic volumes.
- **IST Diurnal Curve & UTC Storage:** Evaluates morning peak (`08:00–10:45 IST`), midday off-peak (`11:00–16:15 IST`), evening peak (`17:30–20:45 IST`), and night off-peak (`22:00–05:45 IST`), storing half-open `[interval_start, interval_end)` intervals in UTC `TIMESTAMPTZ` aligned to `interval_minutes = 15`.
- **Seven Vehicle Categories & DB PCU Weights:** Reads actual `pcu_factor` values from `public.vehicle_categories` and allocates exact integer counts summing to `total_vehicles`.
- **Congestion Calculation:** Uses `intervalCapacityPcu = hourly_capacity_pcu * (interval_minutes / 60)`, `congestion_index = total_pcu / intervalCapacityPcu`, and tiers (`<0.50` `low`, `<0.80` `moderate`, `<1.00` `high`, `>=1.00` `severe`).
- **Turning Movements:** Allocates `left`, `right`, and `straight` integer counts per junction geometry summing strictly to `total_vehicles`.
- **Atomic Persistence & Provenance:** Calls `public.insert_simulated_observations_batch` (`supabase/migrations/20261217000200_simulation_atomic_rpc.sql`, `SECURITY INVOKER`, `service_role`-only) inside a single PostgreSQL transaction, enforcing `is_simulated = true`, `data_source = 'simulated'`, and non-null `scenario_id`. Duplicate intervals fail cleanly with `409 Conflict` (`DUPLICATE_RECORD`).

---

## Implemented Endpoints

- `GET /api/v1/health` — Express HTTP availability check (`database.checked: false`)
- `GET /api/v1/health/database` — Live read-only check against `public.vehicle_categories`
- `GET /api/v1/vehicle-categories` — Lists all 7 vehicle categories ordered by `display_order`
- `GET /api/v1/junctions` — Lists active junctions (`is_active = true`) ordered by `name`
- `GET /api/v1/junctions/:id` — Single active junction lookup (`400` invalid UUID, `404` missing)
- `GET /api/v1/simulation/scenarios` — Lists active simulation scenarios (`isSimulated: true`)
- `POST /api/v1/simulation/generate` — Generates and atomically persists simulated traffic observations

Sample `POST /api/v1/simulation/generate` request:

```json
{
  "startTimestamp": "2026-12-17T00:00:00.000Z",
  "intervalCount": 4
}
```

Sample response (`201 Created`):

```json
{
  "success": true,
  "data": {
    "isSimulated": true,
    "dataSource": "simulated",
    "scenario": {
      "id": "uuid",
      "code": "tp-sim-weekday-typical-v1",
      "name": "TrafficPulse Typical Weekday Simulation (Demo)"
    },
    "windowStart": "2026-12-17T00:00:00.000Z",
    "windowEnd": "2026-12-17T01:00:00.000Z",
    "intervalMinutes": 15,
    "intervalCount": 4,
    "junctionCount": 10,
    "insertedObservations": 40,
    "insertedVehicleCounts": 280,
    "insertedTurningMovements": 120
  },
  "meta": {
    "apiVersion": "v1",
    "isSimulated": true,
    "note": "Generated traffic records are synthetic demo observations and not real Bengaluru traffic measurements."
  }
}
```

---

## Analytics & Historical Aggregation Endpoints (`/api/v1/analytics`)

All analytics endpoints compute aggregations directly in PostgreSQL (`20261217000300_analytics_aggregation_rpcs.sql`), enforce UTC ISO-8601 timestamps (`[start, end)` half-open bounds, max `31`-day span), and tag every response with `isSimulated: true` and `dataSource: "simulated"`.

| Endpoint | Query / Path Parameters | Purpose |
| --- | --- | --- |
| `GET /api/v1/analytics/overview` | `start`, `end`, `scenarioId` | Dataset totals, peak interval, most congested junction, category shares |
| `GET /api/v1/analytics/junctions/:id` | `:id` (UUID), `start`, `end`, `scenarioId` | Single-junction totals, speed, high/low intervals, categories, turning split |
| `GET /api/v1/analytics/traffic-trends` | `start`, `end`, `junctionId`, `scenarioId`, `intervalMinutes` (`15\|30\|60\|1440`), `limit` (`1..1000`) | UTC time-bucketed trends with category totals; excludes incomplete partial buckets |
| `GET /api/v1/analytics/vehicle-distribution` | `start`, `end`, `junctionId`, `scenarioId` | Volume, percentage shares, and PCU contribution across all 7 categories |
| `GET /api/v1/analytics/congestion` | `start`, `end`, `junctionId`, `scenarioId`, `intervalMinutes` | Overall, per-junction, and time-series congestion using stored `congestion_index` & levels |
| `GET /api/v1/analytics/turning-movements` | `start`, `end`, `junctionId`, `scenarioId` | Left/right/straight movement totals, shares, and per-junction breakdown |

### Aggregation Methodology & Partial-Bucket Guard
- Time-series bucketing uses PostgreSQL `date_bin` anchored at Unix epoch in UTC (`TIMESTAMPTZ`).
- Only `(bucket_start, junction_id)` groups whose covered `SUM(interval_minutes)` equals `intervalMinutes` are included, preventing misleading partial edge buckets (`partialBucketsExcluded` is reported in `meta`).
- Requesting `intervalMinutes` finer than stored observations returns `400 UNSUPPORTED_AGGREGATION_INTERVAL`.

Example request & response (`GET /api/v1/analytics/traffic-trends?intervalMinutes=60`):

```json
{
  "success": true,
  "data": {
    "buckets": [
      {
        "bucketStart": "2026-12-17T00:00:00+00:00",
        "bucketEnd": "2026-12-17T01:00:00+00:00",
        "intervalMinutes": 60,
        "observationCount": 40,
        "junctionCount": 10,
        "totalVehicles": 5640,
        "totalPcu": 5402.5,
        "averageCongestionIndex": 0.175,
        "averageSpeedKmh": 39.2,
        "vehicleCategoryTotals": { "car": 1700, "two_wheeler": 2100, "three_wheeler": 800, "bus": 340, "lcv": 350, "truck": 230, "bicycle": 120 }
      }
    ],
    "partialBucketsExcluded": 0,
    "intervalMinutes": 60,
    "isSimulated": true,
    "dataSource": "simulated"
  },
  "meta": { "apiVersion": "v1", "isSimulated": true, "dataSource": "simulated", "count": 24, "intervalMinutes": 60, "partialBucketsExcluded": 0 }
}
```

Example error (`400 Bad Request` / `404 Not Found` / `503 Service Unavailable`):

```json
{
  "success": false,
  "error": { "code": "INVALID_DATE_RANGE", "message": "end must be strictly after start." },
  "timestamp": "2026-12-17T17:45:00.000Z"
}
```

---

## Short-Term Forecasting Endpoints (`/api/v1/forecasts`)

### Forecasting Methodology & Limitations
- **Method (`weighted_diurnal_trend_v1`):** Combines an exponentially decayed weighted average of up to 8 recent 15-minute observations prior to `startTimestamp`, a damped short-term linear slope (`0.45` damping, clamped to `±20%`), and matching IST (`Asia/Kolkata`) time-of-day observations when available (falling back to relative diurnal slope when single-day history lacks a prior matching bucket).
- **PCU & Congestion:** Category forecasts sum strictly to the total predicted vehicles, multiply by database `vehicle_categories.pcu_factor` values for `predicted_pcu`, and classify congestion using the documented `<0.50 / 0.80 / 1.00` volume-to-capacity thresholds.
- **Provenance & Separation:** All forecast records are stored in `public.traffic_forecasts` (never `traffic_observations`) with `is_predicted: true` and `is_simulated_basis: true`.
- **Limitations:** This is an interpretable statistical baseline evaluated against synthetic demo traffic—not an ML model or validated real-world Bengaluru prediction system.

### Supported Horizons & Intervals
- **Supported `horizonMinutes`:** `15`, `30`, `60`, `120`
- **Interval Granularity:** `15` minutes (aligned to UTC `TIMESTAMPTZ` buckets; `target_interval_start >= forecast_generated_at`)
- **Evaluation Metrics:** `GET /api/v1/forecasts/compare` computes `MAE`, `RMSE`, and zero-safe `MAPE` (excluding `actualVehicles = 0`), or returns `status: "insufficient_data"` when no matching observations exist.

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/v1/forecasts/generate` | `POST` | Generates & atomically stores aggregate + 7 category forecasts (`201 Created`, `409` on duplicate) |
| `/api/v1/forecasts` | `GET` | Queries stored aggregate forecasts with nested category breakdowns (`junctionId`, `scenarioId`, `start`, `end`, `horizonMinutes`) |
| `/api/v1/forecasts/compare` | `GET` | Compares stored forecasts with matching actual observations and computes MAE, RMSE, MAPE |
| `/api/v1/forecasts/junctions/:id` | `GET` | Returns forecast records for a single active junction (`400`/`404` on bad/missing UUID) |
| `/api/v1/forecasts/:id` | `GET` | Retrieves a single forecast record by UUID |

Sample `POST /api/v1/forecasts/generate` request:

```json
{
  "startTimestamp": "2026-12-17T12:00:00.000Z",
  "horizonMinutes": 60
}
```

---

## API Documentation, Postman & Frontend Integration

- **OpenAPI 3.1 Specification:** [docs/openapi.json](docs/openapi.json) (machine-readable OpenAPI 3.1.0 contract covering all 18 endpoints; Swagger UI runtime middleware is intentionally omitted to avoid extra runtime dependencies).
- **Postman Collection:** [postman/TrafficPulse_Mobility_Demo_API.postman_collection.json](postman/TrafficPulse_Mobility_Demo_API.postman_collection.json) (8 folders, 19 requests with `pm.test` assertions).
- **Postman Local Environment Example:** [postman/TrafficPulse_Local.postman_environment.example.json](postman/TrafficPulse_Local.postman_environment.example.json) (`baseUrl = http://localhost:5000`, zero secrets).
- **Frontend Integration Guide:** [docs/FRONTEND_INTEGRATION_GUIDE.md](docs/FRONTEND_INTEGRATION_GUIDE.md).
- **Contract Consistency Note:** Resource/analytics/forecast endpoints use `{ success, data, meta }`, while `/api/v1/health` and `/api/v1/health/database` preserve their flat Phase 4.1 health envelope. All errors use `{ success: false, error: { code, message }, timestamp }`. `GET /api/v1/forecasts` and `/compare` enforce `400 INVALID_LIMIT` when `limit > 500` (matching `/analytics/traffic-trends` at `1000`).

---

## Automated Tests & Limitations

Run the offline automated test suite (no network or live credentials required):

```bash
npm --prefix backend test
```

- **Known Limitations:** `POST /api/v1/simulation/generate` caps requests at `96` intervals and `960` total observations per call to prevent uncontrolled database growth; no destructive reset endpoint is exposed; forecasting and historical analytics endpoints are deferred to Phase 4.5+.
