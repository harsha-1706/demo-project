# TrafficPulse Backend

Modular **Node.js + Express.js** REST API backend for **TrafficPulse** (an independent Mobility Tech traffic analytics demo inspired by the Bengaluru Mobility Challenge 2024).

> **Current Phase (4.4 — Traffic Network Setup & Simulation Data Engine):**
> Adds a 10-junction synthetic demo network, a default weekday simulation scenario (`tp-sim-weekday-typical-v1`), a deterministic diurnal traffic simulation engine, atomic PostgreSQL batch persistence via RPC (`insert_simulated_observations_batch`), and controlled simulation API endpoints. **Forecasting, analytics dashboards, and AI/ML are deferred to subsequent phases.**

---

## Architecture & Directory Structure

```text
backend/
  package.json
  package-lock.json
  .env.example
  README.md
  src/
    app.js
    server.js
    config/
      env.js
      supabase.js
    repositories/
      junction.repository.js
      simulation.repository.js
      vehicle-category.repository.js
    services/
      database-health.service.js
      junction.service.js
      simulation.service.js
      vehicle-category.service.js
    simulation/
      demo-network.js
      init-demo-network.js
      traffic-generator.js
      traffic-patterns.js
    controllers/
      health.controller.js
      junction.controller.js
      simulation.controller.js
      vehicle-category.controller.js
    routes/
      health.routes.js
      junction.routes.js
      simulation.routes.js
      vehicle-category.routes.js
    middleware/
      error.middleware.js
      not-found.middleware.js
    utils/
      errors.js
  tests/
    env.test.js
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

## Automated Tests & Limitations

Run the offline automated test suite (no network or live credentials required):

```bash
npm --prefix backend test
```

- **Known Limitations:** `POST /api/v1/simulation/generate` caps requests at `96` intervals and `960` total observations per call to prevent uncontrolled database growth; no destructive reset endpoint is exposed; forecasting and historical analytics endpoints are deferred to Phase 4.5+.
