# TrafficPulse Backend

Modular **Node.js + Express.js** REST API backend for **TrafficPulse** (an independent Mobility Tech traffic analytics demo inspired by the Bengaluru Mobility Challenge 2024).

> **Current Phase (4.2 — Secure Supabase Connection & Live Database Verification):**
> Establishes the server-side Supabase JavaScript Client (`@supabase/supabase-js`) and live read-only database connectivity verification (`GET /api/v1/health/database`) against `public.vehicle_categories`. **Traffic analytics, simulation, forecasting, and full CRUD REST endpoints are deferred to Phase 4.3 and subsequent phases.**

---

## Directory Structure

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
    controllers/
      health.controller.js
    routes/
      health.routes.js
    services/
      database-health.service.js
    middleware/
      error.middleware.js
      not-found.middleware.js
  tests/
    env.test.js
    health.test.js
    supabase.test.js
```

---

## Prerequisites

- **Node.js:** v20+ recommended (verified with Node.js `v24.21.0`)
- **npm:** v10+
- **Supabase Project:** TrafficPulse `demo-project` (`https://bcvseouobwiuuocqgkng.supabase.co`)

---

## Installation

From the `backend/` directory:

```bash
npm install
```

Or from the repository root:

```bash
npm --prefix backend install
```

---

## Environment Configuration & Security

Copy `backend/.env.example` to `backend/.env` locally (never commit `.env` or share secrets):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | One of `development`, `test`, `production` |
| `PORT` | No | `5000` | HTTP port (`1`–`65535`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `SUPABASE_URL` | Yes (Phase 4.2+) | `https://bcvseouobwiuuocqgkng.supabase.co` | TrafficPulse Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (Phase 4.2+) | *(empty)* | Server-side Supabase service-role key (**never expose to frontend or commit**) |

### Security Notes
- `SUPABASE_SERVICE_ROLE_KEY` bypasses Supabase Row Level Security (RLS) and is configured in `backend/src/config/supabase.js` with `autoRefreshToken: false`, `persistSession: false`, and `detectSessionInUrl: false` for server-only usage.
- Never place `SUPABASE_SERVICE_ROLE_KEY` in `.env.example`, frontend code, logs, or API error payloads.
- `GET /api/v1/health/database` catches internal database/network exceptions and returns sanitized `503` responses (`DATABASE_NOT_CONFIGURED` or `DATABASE_UNREACHABLE`) without leaking credentials or connection strings.

---

## Running the Backend Locally

Start the server:

```bash
npm --prefix backend start
```

Start with automatic file-watch reload during development:

```bash
npm --prefix backend run dev
```

---

## Health Endpoints

### 1. `GET /api/v1/health`
Lightweight Express HTTP availability check (`200 OK`, `database.checked: false`). Does not open a database connection.

### 2. `GET /api/v1/health/database`
Executes a live, read-only query against `public.vehicle_categories` (`code, name, pcu_factor, display_order` ordered by `display_order`) via `@supabase/supabase-js`:
- Returns `200 OK` with `database.connected: true`, `verifiedTable: "vehicle_categories"`, `vehicleCategoryCount: 7`, `expectedCategoriesVerified: true`, and the 7 seeded category records.
- Returns `503 Service Unavailable` with sanitized error JSON if Supabase credentials are unconfigured or the database is unreachable.

---

## Automated Tests vs. Live Integration Verification

Run the automated unit and HTTP test suite (independent of network/live credentials using an injected mock Supabase client):

```bash
npm --prefix backend test
```

Tests cover:
- Environment validation and missing Supabase configuration checks (`tests/env.test.js`)
- Supabase client initialization guards, read-only query contract, and error sanitization (`tests/supabase.test.js`)
- `GET /api/v1/health`, `GET /api/v1/health/database` (`200` and `503` paths), secret non-leakage, `404`, `400`, and `500` error handling (`tests/health.test.js`)

### Live Integration Verification
With valid `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` stored locally in `backend/.env` (gitignored), live integration was verified by starting the Express server and calling `GET /api/v1/health` and `GET /api/v1/health/database`, confirming a live `200 OK` response from `https://bcvseouobwiuuocqgkng.supabase.co` returning all seven seeded `vehicle_categories` records (`car`, `two_wheeler`, `three_wheeler`, `bus`, `lcv`, `truck`, `bicycle`).

---

## Known Limitations (Phase 4.2)
- Only health/connectivity endpoints are implemented; junction, observation, turning-movement, simulation, and forecast REST endpoints are deferred to Phase 4.3+.
