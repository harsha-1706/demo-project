# TrafficPulse Backend

Modular **Node.js + Express.js** REST API backend for **TrafficPulse** (an independent Mobility Tech traffic analytics demo inspired by the Bengaluru Mobility Challenge 2024).

> **Current Phase (4.1 — Foundation Initialization):**
> This scaffold establishes the Express application structure, environment configuration validation, basic security middleware, centralized error handling, automated unit/HTTP tests, and the backend health endpoint. **Supabase client integration, simulated data ingestion, and functional traffic analytics APIs are intentionally deferred to Phase 4.2 and subsequent phases.**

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
    controllers/
      health.controller.js
    routes/
      health.routes.js
    middleware/
      error.middleware.js
      not-found.middleware.js
  tests/
    env.test.js
    health.test.js
```

---

## Prerequisites

- **Node.js:** v20+ recommended (verified with Node.js `v24.21.0`)
- **npm:** v10+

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

## Environment Configuration

Copy `backend/.env.example` to `backend/.env` for local development (never commit `.env` or real keys):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | One of `development`, `test`, `production` |
| `PORT` | No | `5000` | HTTP port (`1`–`65535`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `SUPABASE_URL` | Phase 4.2+ | `https://bcvseouobwiuuocqgkng.supabase.co` | TrafficPulse Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Phase 4.2+ | *(empty)* | Server-side Supabase service-role key (**never expose to frontend or commit**) |

> **Security Note:** `SUPABASE_SERVICE_ROLE_KEY` bypasses Supabase Row Level Security (RLS) and must remain strictly server-side inside `backend/.env`.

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

## Health Endpoint

- **Endpoint:** `GET /api/v1/health`
- **Purpose:** Confirms Express HTTP server availability, active environment, API version (`v1`), and timestamp.
- **Limitation:** Does **not** verify database connectivity yet (`database.checked: false`). Database connectivity verification is scheduled for Phase 4.2.

Example response (`200 OK`):

```json
{
  "success": true,
  "service": "trafficpulse-backend",
  "status": "ok",
  "environment": "development",
  "apiVersion": "v1",
  "database": {
    "checked": false,
    "note": "Backend HTTP health check only; Supabase connectivity verification is scheduled for Phase 4.2."
  },
  "timestamp": "2026-12-17T17:12:00.000Z"
}
```

---

## Running Automated Tests

Uses Node.js's built-in test runner (`node --test`):

```bash
npm --prefix backend test
```

Tests cover:
- Environment defaults, validation errors (`PORT`, `NODE_ENV`, `SUPABASE_URL`), and missing required Supabase variable checks
- `GET /api/v1/health` status and JSON contract
- `404` unknown route handling
- `400` malformed JSON handling and `500` centralized error middleware behavior
