# TrafficPulse Backend

Modular **Node.js + Express.js** REST API backend for **TrafficPulse** (an independent Mobility Tech traffic analytics demo inspired by the Bengaluru Mobility Challenge 2024).

> **Current Phase (4.3 — Database Access Layer & Initial Read-Only REST APIs):**
> Establishes the repository/service/controller layering (`routes -> controllers -> services -> repositories -> Supabase client`) and exposes read-only endpoints for `vehicle_categories` and `junctions`. **Traffic simulation, historical analytics, and forecasting endpoints are deferred to Phase 4.4 and subsequent phases.**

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
      vehicle-category.repository.js
    services/
      database-health.service.js
      junction.service.js
      vehicle-category.service.js
    controllers/
      health.controller.js
      junction.controller.js
      vehicle-category.controller.js
    routes/
      health.routes.js
      junction.routes.js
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
    supabase.test.js
    vehicle-categories.test.js
```

### Layering Responsibilities
- **Routes (`src/routes/`):** Map HTTP paths and verbs to controller handlers.
- **Controllers (`src/controllers/`):** Parse request parameters, invoke services, and format standardized JSON envelopes (`{ success, data, meta }`).
- **Services (`src/services/`):** Validate input (e.g., UUID format), map database records to clean public API objects, and enforce business/domain rules.
- **Repositories (`src/repositories/`):** Execute explicit-column Supabase queries (`select(...)`, never `select('*')`) through `executeSupabaseRead` with zero HTTP coupling.
- **Config & Middleware (`src/config/`, `src/middleware/`, `src/utils/`):** Environment validation, server-side Supabase client initialization, security middleware (`helmet`, `cors`), centralized error handling, and sanitized error helpers.

---

## Prerequisites

- **Node.js:** v20+ recommended (verified with Node.js `v24.21.0`)
- **npm:** v10+
- **Supabase Project:** TrafficPulse `demo-project` (`https://bcvseouobwiuuocqgkng.supabase.co`)

---

## Installation & Local Startup

```bash
npm --prefix backend install
```

Copy `backend/.env.example` to `backend/.env` locally (never commit `.env` or share secrets), set `SUPABASE_SERVICE_ROLE_KEY`, and run:

```bash
npm --prefix backend start
```

Or with file-watch reload in development:

```bash
npm --prefix backend run dev
```

---

## Implemented Endpoints

### 1. `GET /api/v1/health`
Lightweight Express HTTP availability check (`200 OK`, `database.checked: false`).

### 2. `GET /api/v1/health/database`
Executes a live, read-only query against `public.vehicle_categories` via `@supabase/supabase-js` and reports connection status (`200 OK` when connected, `503` when unconfigured or unreachable).

### 3. `GET /api/v1/vehicle-categories`
Returns all vehicle categories from `public.vehicle_categories` ordered by `display_order` ascending.

Sample response (`200 OK`):

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "code": "car",
      "name": "Cars",
      "pcuFactor": 1,
      "displayOrder": 1,
      "description": "Passenger cars, hatchbacks, sedans, and SUVs"
    }
  ],
  "meta": {
    "count": 7,
    "apiVersion": "v1"
  }
}
```

### 4. `GET /api/v1/junctions`
Returns active junctions (`is_active = true`) from `public.junctions` ordered by `name` ascending. Returns `200 OK` with `data: []` and `meta.count: 0` when no active junctions exist yet.

Sample response when empty (`200 OK`):

```json
{
  "success": true,
  "data": [],
  "meta": {
    "count": 0,
    "apiVersion": "v1"
  }
}
```

### 5. `GET /api/v1/junctions/:id`
Looks up a single active junction by UUID:
- `200 OK` with `{ success: true, data: { ... }, meta: { apiVersion: "v1" } }` if found.
- `400 Bad Request` (`INVALID_ID`) if `:id` is not a valid UUID.
- `404 Not Found` (`JUNCTION_NOT_FOUND`) if no active junction matches `:id`.

---

## Automated Tests

Run the offline automated test suite (uses injected mock Supabase clients; no network or live credentials required):

```bash
npm --prefix backend test
```

---

## Live Database Verification & Current Data Limitations

- **Live Supabase Verification:** Verified against `https://bcvseouobwiuuocqgkng.supabase.co` with `GET /api/v1/health` (`200`), `GET /api/v1/health/database` (`200`, `7` categories), `GET /api/v1/vehicle-categories` (`200`, returning all `7` seeded vehicle categories), `GET /api/v1/junctions` (`200`, empty array `[]`), and `GET /api/v1/junctions/:id` (`400` on invalid UUID, `404` on unknown UUID).
- **Current Data Limitations:** `public.junctions`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, and `traffic_forecasts` currently contain `0` rows. Simulated junctions and traffic observations will be introduced in Phase 4.4 with explicit simulated-data provenance.
