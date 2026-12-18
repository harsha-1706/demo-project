# TrafficPulse Frontend Integration Guide

This guide explains how the TrafficPulse frontend (`nihal-frontend`) consumes the Express.js REST API (`harsha-backend`).

> **Important Security & Data Provenance Rules**
> 1. **Never connect the frontend directly to Supabase** or include `SUPABASE_SERVICE_ROLE_KEY` in frontend code or `.env` files. All database access goes through the Express REST API.
> 2. **Simulated Demo Disclaimer:** All observations (`isSimulated: true`, `dataSource: "simulated"`) and forecasts (`isPredicted: true`, `isSimulatedBasis: true`) represent synthetic demo traffic inspired by the Bengaluru Mobility Challenge 2024—never present them as real Bengaluru authority measurements.
> 3. **Keep Observations & Forecasts Visually Distinct:** Never sum or mix historical observations from `/api/v1/analytics/*` with predictions from `/api/v1/forecasts/*` without clearly labeling predicted series (e.g., dashed chart lines and `"Predicted (Simulated Basis)"` badges).

---

## 1. Base URL & CORS

- **Production Base URL:** `https://trafficpulse-api.vercel.app/api/v1` (CORS allows `https://trafficpulse-web.vercel.app`)
- **Local Development Base URL:** `http://localhost:5000/api/v1`
- **Default Local Allowed CORS Origins:** `http://localhost:3000,http://localhost:3100,http://localhost:5173` (configurable via backend `CORS_ORIGIN`)

---

## 2. Complete Endpoint Inventory (23 Endpoints)

| Method | Path | DB Write? | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | No | Express server availability |
| `GET` | `/api/v1/health/database` | No | Live Supabase read check (`vehicle_categories`) |
| `GET` | `/api/v1/vehicle-categories` | No | All 7 vehicle categories & PCU weights |
| `GET` | `/api/v1/junctions` | No | Active demo junctions |
| `GET` | `/api/v1/junctions/:id` | No | Single active junction by UUID |
| `GET` | `/api/v1/simulation/scenarios` | No | Active synthetic simulation scenarios |
| `POST` | `/api/v1/simulation/generate` | **Yes** | Generate synthetic observation intervals |
| `GET` | `/api/v1/analytics/overview` | No | Global KPI summary, peak interval, category shares |
| `GET` | `/api/v1/analytics/junctions/:id` | No | Single-junction analytics & turning movements |
| `GET` | `/api/v1/analytics/traffic-trends` | No | UTC time-bucketed volume & category series |
| `GET` | `/api/v1/analytics/vehicle-distribution` | No | Category counts, shares, and PCU contribution |
| `GET` | `/api/v1/analytics/congestion` | No | Congestion tiers, junction rankings, and time-series |
| `GET` | `/api/v1/analytics/turning-movements` | No | Left/right/straight movement totals & shares |
| `POST` | `/api/v1/forecasts/generate` | **Yes** | Generate statistical short-term forecasts (`15\|30\|60\|120` min) |
| `GET` | `/api/v1/forecasts` | No | List stored statistical forecasts (`weighted_diurnal_trend_v1`) |
| `GET` | `/api/v1/forecasts/compare` | No | Forecast vs actual comparison & MAE/RMSE/MAPE |
| `GET` | `/api/v1/forecasts/junctions/:id` | No | Stored forecasts for a specific junction |
| `GET` | `/api/v1/forecasts/:id` | No | Single forecast record by UUID |
| `POST` | `/api/v1/ai/predict` | Optional (`persist=true`) | Run Ridge Regression ML predictions (`traffic_ml_model_v1`) with grounded explanation |
| `GET` | `/api/v1/ai/predictions` | No | List stored ML prediction records |
| `GET` | `/api/v1/ai/predictions/:junctionId` | No | Stored ML predictions or on-demand ML inference |
| `GET` | `/api/v1/ai/model/evaluation` | No | Walk-forward chronological evaluation report & limitations |
| `POST` | `/api/v1/ai/explain` | No | Grounded structured explanation (`deterministic_analytics` fallback / optional server LLM) |

---

## 3. Fetching Data in JavaScript (`fetch`)

### A. Fetch Junctions
```js
const res = await fetch('http://localhost:5000/api/v1/junctions');
const payload = await res.json();
// payload.data -> Array<{ id, code, name, corridor, city, latitude, longitude, junctionType, laneCount, hourlyCapacityPcu, isActive }>
// payload.meta -> { count, apiVersion: 'v1' }
```

### B. Fetch Overview & Time-Series Analytics
```js
const params = new URLSearchParams({
  start: '2026-12-17T00:00:00.000Z',
  end: '2026-12-18T00:00:00.000Z',
  intervalMinutes: '60',
});
const res = await fetch(`http://localhost:5000/api/v1/analytics/traffic-trends?${params}`);
const payload = await res.json();
// payload.data.buckets -> [{ bucketStart, bucketEnd, totalVehicles, totalPcu, averageCongestionIndex, averageSpeedKmh, vehicleCategoryTotals }]
// payload.data.isSimulated === true
// payload.data.dataSource === 'simulated'
```

### C. Fetch Forecasts for a Junction
```js
const res = await fetch(`http://localhost:5000/api/v1/forecasts/junctions/${junctionId}?horizonMinutes=120`);
const payload = await res.json();
// payload.data.forecasts -> [{ id, targetIntervalStart, targetIntervalEnd, predictedVehicleCount, predictedPcu, predictedCongestionIndex, predictedCongestionLevel, estimatedSpeedKmh, confidenceLower, confidenceUpper, confidenceScore, isPredicted: true, isSimulatedBasis: true, categoryBreakdown: [...] }]
```

---

## 4. Error, Loading & Empty States

All errors use a uniform JSON envelope:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_ID",
    "message": "Invalid junction ID. Expected a valid UUID."
  },
  "timestamp": "2026-12-17T18:00:00.000Z"
}
```

- **`400`**: Invalid UUID, date range (`end <= start`), > 31-day span, unsupported `intervalMinutes` or `horizonMinutes`.
- **`404`**: Missing junction or forecast ID.
- **`409`**: Duplicate observation or forecast generation window (`DUPLICATE_RECORD`).
- **`503`**: Database unavailable (`DATABASE_UNREACHABLE` / `DATABASE_NOT_CONFIGURED`) — show a retry banner.
- **Empty States:** Endpoints return `200 OK` with `data: []` (or `totalVehicles: 0`, `buckets: []`, `evaluation.status: "insufficient_data"`). Render a clear empty-state card rather than assuming non-zero data.

---

## 5. Timestamp & Timezone Conventions

- All API timestamps (`start`, `end`, `bucketStart`, `targetIntervalStart`, `forecastGeneratedAt`) are **UTC ISO-8601 strings**.
- Format timestamps to `Asia/Kolkata` (`IST`, `UTC+05:30`) in the browser UI using `Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ... })` for display labels while sending UTC ISO strings to the API.
