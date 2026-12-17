# TrafficPulse — Database Design Blueprint

> **Phase 1–2: Database Design & PostgreSQL Implementation Specification**
> **Target Database:** Supabase PostgreSQL 15+ (accessed via `@supabase/supabase-js` from a Node.js / Express.js REST backend)
> **Implementation Files:** [20261217000100_initial_trafficpulse_schema.sql](supabase/migrations/20261217000100_initial_trafficpulse_schema.sql) and [seed.sql](supabase/seed.sql)
> **Data Disclaimer:** All sample values shown here are conceptual and represent simulated demo data, never genuine Bengaluru traffic measurements.

---

## 1. Project Database Overview

**TrafficPulse** is an independent **Mobility Tech** traffic analytics demo project inspired by the Bengaluru Mobility Challenge 2024 (it is not the original competition solution). The application visualizes vehicle movement, traffic volume, junction-level patterns, historical trends, congestion indicators, and short-term traffic forecasts.

Because the initial demo uses structured, prepared, and **simulated traffic observations** rather than live CCTV video processing or computer vision pipelines, the database is designed around three core architectural principles:

1. **Strict Provenance & Simulation Transparency:** Every observed record carries explicit provenance metadata (`is_simulated`, `data_source`, and `scenario_id`), and every forecast record carries prediction flags (`is_predicted`, `is_simulated_basis`) so simulated or predicted values are never presented as genuine real-world Bengaluru traffic measurements.
2. **Clean Separation of Observations and Forecasts:** Historical/simulated observations (`traffic_observations` + breakdown tables) are stored separately from future predictions (`traffic_forecasts`), preventing accidental mixing of past ground/demo counts with forecasted volumes.
3. **Extensibility for Real Traffic Feeds:** By making `scenario_id` nullable when `is_simulated = false` and keying provenance via `data_source`, future IoT loop detectors or computer-vision pipelines can write into the same relational model without schema redesign.

---

## 2. Data Requirements

The relational schema must reliably support:

- **Multiple Traffic Junctions:** Geographic coordinates, road corridor context, junction type, lane/capacity parameters for congestion calculations, and active status.
- **Seven Vehicle Categories:**
  1. `Cars`
  2. `Buses`
  3. `Trucks`
  4. `Three-wheelers`
  5. `Two-wheelers`
  6. `Light Commercial Vehicles (LCVs)`
  7. `Bicycles`
- **Timestamped Interval Observations:** Vehicle counts aggregated over well-defined, non-overlapping time intervals (e.g., 15-minute buckets) with timezone-aware UTC timestamps.
- **Turning Movements:** Directional counts (`left`, `right`, `straight`) per junction observation interval.
- **Historical Trends & Peak/Off-Peak Analysis:** Hourly, daily, and day-of-week aggregations across junctions and vehicle types.
- **Short-Term Traffic Forecasting:** Future interval predictions with horizon metadata, model version tracking, and confidence bounds.
- **Congestion Indicators:** Capacity-normalized metrics (volume-to-capacity ratio / PCU-weighted congestion index and categorical severity level).
- **Simulation Scenario Tracking:** Grouping simulated datasets by scenario configuration (e.g., weekday peak, weekend off-peak, monsoon slowdown) for reproducible demo runs and scenario filtering.
- **Dashboard Analytics:** Low-latency read queries for multi-junction comparisons, category distributions, movement breakdowns, trend charts, and forecast overlays.

---

## 3. Proposed Schema & Entity Evaluation

While evaluating the initial six proposed entities (`junctions`, `vehicle_categories`, `traffic_observations`, `turning_movements`, `traffic_forecasts`, `simulation_scenarios`), a critical normalization issue arises between `traffic_observations` and `vehicle_categories`:

- Storing seven separate category columns (`car_count`, `bus_count`, etc.) directly on `traffic_observations` would violate First Normal Form (1NF), orphan the `vehicle_categories` table, and require schema alterations for any future vehicle class.
- Conversely, repeating an entire `traffic_observations` row seven times per interval (once per category) would duplicate interval timestamps, speed, congestion metrics, and scenario links sevenfold (Third Normal Form violation) and complicate turning-movement linkage.

**Design Decision:** Introduce **`observation_vehicle_counts`** as a normalized child table between `traffic_observations` and `vehicle_categories`. `traffic_observations` acts as the canonical **junction + time-interval + provenance** header, while `observation_vehicle_counts` stores per-category counts and `turning_movements` stores per-direction counts.

### Summary of Entities (7 Tables)

| # | Table Name | Classification | Purpose |
| --- | --- | --- | --- |
| 1 | `junctions` | Master / Dimension | Physical or simulated road intersections and capacity attributes |
| 2 | `vehicle_categories` | Reference / Lookup | Canonical 7 vehicle classes and Passenger Car Unit (PCU) weights |
| 3 | `simulation_scenarios` | Metadata / Provenance | Simulation run configurations and parameters for demo data |
| 4 | `traffic_observations` | Core Fact Header | Interval-level junction observation window, provenance, and congestion summary |
| 5 | `observation_vehicle_counts` | Fact Breakdown | Vehicle counts by category for each observation interval |
| 6 | `turning_movements` | Fact Breakdown | Vehicle counts by turning direction (`left`, `right`, `straight`) per interval |
| 7 | `traffic_forecasts` | Prediction Fact | Short-term predicted volume and congestion for future intervals |

---

## 4. Detailed Table Definitions

> **Convention:** All timestamps use PostgreSQL `TIMESTAMPTZ` stored in UTC (converted to `Asia/Kolkata` at the presentation layer as needed). Primary keys use `UUID` with `DEFAULT gen_random_uuid()` for consistency across Supabase PostgreSQL and `@supabase/supabase-js`.

---

### 4.1 `junctions`

**Purpose:** Stores monitored or simulated traffic junctions, their geographic metadata, and baseline road capacity used for congestion indicator calculations.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique junction identifier |
| `code` | `VARCHAR(32)` | `NOT NULL` | — | `UNIQUE` | Short stable code (e.g., `BLR-SLK-01`) |
| `name` | `VARCHAR(120)` | `NOT NULL` | — | — | Human-readable junction name |
| `corridor` | `VARCHAR(120)` | `NULL` | `NULL` | — | Arterial road or corridor name (e.g., `Outer Ring Road`) |
| `city` | `VARCHAR(80)` | `NOT NULL` | `'Bengaluru'` | — | City context label |
| `latitude` | `NUMERIC(9,6)` | `NOT NULL` | — | `CHECK (latitude BETWEEN -90 AND 90)` | WGS84 latitude |
| `longitude` | `NUMERIC(9,6)` | `NOT NULL` | — | `CHECK (longitude BETWEEN -180 AND 180)` | WGS84 longitude |
| `junction_type` | `VARCHAR(32)` | `NOT NULL` | `'signalized_4way'` | `CHECK (junction_type IN ('signalized_4way', 'signalized_3way', 'roundabout', 'flyover_interchange', 'other'))` | Intersection geometry classification |
| `lane_count` | `SMALLINT` | `NOT NULL` | `4` | `CHECK (lane_count > 0)` | Total effective approach lanes |
| `hourly_capacity_pcu` | `INTEGER` | `NOT NULL` | — | `CHECK (hourly_capacity_pcu > 0)` | Estimated junction throughput capacity in PCU/hour |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | — | Indicates whether junction is active in analytics |
| `external_ref_code` | `VARCHAR(64)` | `NULL` | `NULL` | `UNIQUE` (when non-null) | Optional ID for future real sensor/city feeds |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | — | Record creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | — | Last update timestamp |

- **Unique Constraints:** `uq_junctions_code (code)`, partial unique `uq_junctions_external_ref (external_ref_code) WHERE external_ref_code IS NOT NULL`.
- **Indexes:**
  - Primary key index on `(id)`.
  - Unique index on `(code)`.
  - Partial index `idx_junctions_active` on `(is_active, name) WHERE is_active = true`.
- **Relationships:**
  - One-to-many (`1:N`) with `traffic_observations`.
  - One-to-many (`1:N`) with `traffic_forecasts`.

---

### 4.2 `vehicle_categories`

**Purpose:** Reference table defining the seven required vehicle categories and their Passenger Car Unit (PCU) equivalency factors so mixed-traffic congestion metrics reflect real-world road space usage.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique category identifier |
| `code` | `VARCHAR(32)` | `NOT NULL` | — | `UNIQUE`, `CHECK (code IN ('car', 'bus', 'truck', 'three_wheeler', 'two_wheeler', 'lcv', 'bicycle'))` | Canonical machine code |
| `name` | `VARCHAR(64)` | `NOT NULL` | — | `UNIQUE` | Display label (e.g., `Cars`, `Light Commercial Vehicles (LCVs)`) |
| `pcu_factor` | `NUMERIC(4,2)` | `NOT NULL` | — | `CHECK (pcu_factor > 0)` | Passenger Car Unit weight (e.g., Car = `1.00`, Two-wheeler = `0.50`, Bus = `3.00`) |
| `display_order` | `SMALLINT` | `NOT NULL` | — | `UNIQUE`, `CHECK (display_order BETWEEN 1 AND 20)` | Deterministic chart/legend ordering |
| `description` | `TEXT` | `NULL` | `NULL` | — | Optional classification notes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | — | Record creation timestamp |

**Canonical Seven Categories Represented:**

| `display_order` | `code` | `name` | Indicative `pcu_factor` |
| --- | --- | --- | --- |
| 1 | `car` | Cars | `1.00` |
| 2 | `two_wheeler` | Two-wheelers | `0.50` |
| 3 | `three_wheeler` | Three-wheelers | `0.80` |
| 4 | `bus` | Buses | `3.00` |
| 5 | `lcv` | Light Commercial Vehicles (LCVs) | `1.50` |
| 6 | `truck` | Trucks | `3.00` |
| 7 | `bicycle` | Bicycles | `0.25` |

*(Exact PCU weights follow Indian Road Congress / urban mixed-traffic conventions and are configurable in Phase 2 seed data; see Section 11.)*

- **Unique Constraints:** `uq_vehicle_categories_code (code)`, `uq_vehicle_categories_name (name)`, `uq_vehicle_categories_order (display_order)`.
- **Indexes:**
  - Primary key index on `(id)`.
  - Unique indexes on `(code)` and `(display_order)`.
- **Relationships:**
  - One-to-many (`1:N`) with `observation_vehicle_counts`.
  - One-to-many (`1:N`) with `traffic_forecasts` (optional category-level forecasts).

---

### 4.3 `simulation_scenarios`

**Purpose:** Tracks every simulated data generation scenario/run so demo records are fully traceable, filterable by scenario in the UI, and never confused with real measurements.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique scenario identifier |
| `code` | `VARCHAR(48)` | `NOT NULL` | — | `UNIQUE` | Stable slug (e.g., `sim-weekday-peak-v1`) |
| `name` | `VARCHAR(120)` | `NOT NULL` | — | — | Display name (e.g., `Weekday Morning Peak Simulation`) |
| `description` | `TEXT` | `NOT NULL` | — | — | Narrative explaining traffic assumptions |
| `scenario_type` | `VARCHAR(32)` | `NOT NULL` | `'baseline'` | `CHECK (scenario_type IN ('baseline', 'peak_surge', 'weekend', 'weather_disruption', 'event_impact', 'custom'))` | Scenario category |
| `interval_minutes` | `SMALLINT` | `NOT NULL` | `15` | `CHECK (interval_minutes IN (5, 10, 15, 30, 60))` | Time-bucket granularity used in generation |
| `window_start` | `TIMESTAMPTZ` | `NOT NULL` | — | — | Start of simulated coverage window |
| `window_end` | `TIMESTAMPTZ` | `NOT NULL` | — | `CHECK (window_end > window_start)` | End of simulated coverage window |
| `parameters` | `JSONB` | `NOT NULL` | `'{}'::jsonb` | — | Generator weights, seed, congestion multipliers |
| `is_default` | `BOOLEAN` | `NOT NULL` | `false` | — | Marks default demo scenario for dashboard load |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | — | Controls visibility in dashboard scenario selector |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | — | Scenario creation timestamp |

- **Unique Constraints:** `uq_simulation_scenarios_code (code)`, plus partial unique index `uq_simulation_scenarios_single_default` on `(is_default) WHERE is_default = true` (guarantees at most one default scenario).
- **Indexes:**
  - Primary key index on `(id)`.
  - Partial index `idx_scenarios_active` on `(is_active, created_at DESC) WHERE is_active = true`.
- **Relationships:**
  - One-to-many (`1:N`) with `traffic_observations`.
  - One-to-many (`1:N`) with `traffic_forecasts`.

---

### 4.4 `traffic_observations`

**Purpose:** Canonical observation header representing a single junction over one half-open time interval `[interval_start, interval_end)` from a specific data source or simulation scenario. Stores interval provenance and interval-level traffic/congestion summaries.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique observation interval identifier |
| `junction_id` | `UUID` | `NOT NULL` | — | `FK -> junctions(id) ON DELETE RESTRICT` | Observed junction |
| `scenario_id` | `UUID` | `NULL` | `NULL` | `FK -> simulation_scenarios(id) ON DELETE RESTRICT` | Simulation scenario (required when `is_simulated = true`) |
| `data_source` | `VARCHAR(24)` | `NOT NULL` | `'simulated'` | `CHECK (data_source IN ('simulated', 'sensor', 'manual', 'cv_pipeline'))` | Origin of observation |
| `is_simulated` | `BOOLEAN` | `NOT NULL` | `true` | — | Explicit simulated-data flag |
| `interval_start` | `TIMESTAMPTZ` | `NOT NULL` | — | — | Inclusive start of observation window (UTC) |
| `interval_end` | `TIMESTAMPTZ` | `NOT NULL` | — | `CHECK (interval_end > interval_start)` | Exclusive end of observation window (UTC) |
| `interval_minutes` | `SMALLINT` | `NOT NULL` | `15` | `CHECK (interval_minutes > 0 AND interval_minutes <= 1440)` | Duration of bucket in minutes |
| `total_vehicles` | `INTEGER` | `NOT NULL` | `0` | `CHECK (total_vehicles >= 0)` | Total vehicles across all 7 categories in interval |
| `total_pcu` | `NUMERIC(10,2)` | `NOT NULL` | `0.00` | `CHECK (total_pcu >= 0)` | Sum of category counts weighted by `pcu_factor` |
| `avg_speed_kmh` | `NUMERIC(5,2)` | `NULL` | `NULL` | `CHECK (avg_speed_kmh IS NULL OR (avg_speed_kmh >= 0 AND avg_speed_kmh <= 150))` | Estimated/observed mean speed (km/h) |
| `congestion_index` | `NUMERIC(5,4)` | `NOT NULL` | `0.0000` | `CHECK (congestion_index >= 0)` | Interval PCU volume divided by scaled interval capacity |
| `congestion_level` | `VARCHAR(16)` | `NOT NULL` | `'low'` | `CHECK (congestion_level IN ('low', 'moderate', 'high', 'severe'))` | Categorized congestion state |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | — | Ingestion timestamp |

- **Check Constraints:**
  - `chk_observations_provenance`:
    `((is_simulated = true AND data_source = 'simulated' AND scenario_id IS NOT NULL) OR (is_simulated = false AND data_source <> 'simulated' AND scenario_id IS NULL))`
  - `chk_observations_interval_duration`:
    `EXTRACT(EPOCH FROM (interval_end - interval_start)) = (interval_minutes * 60)` (uses immutable interval subtraction and epoch extraction)
- **Unique Constraints (Duplicate Prevention):**
  - `uq_observations_natural_key`: `UNIQUE NULLS NOT DISTINCT (junction_id, scenario_id, data_source, interval_start, interval_end)` (PostgreSQL 15+ / Supabase native support; prevents duplicates both when `scenario_id` is set and when `scenario_id IS NULL`).
- **Indexes:**
  - `idx_obs_junction_time`: `(junction_id, interval_start DESC)` — powers single-junction time-series and peak-hour queries.
  - `idx_obs_scenario_junction_time`: `(scenario_id, junction_id, interval_start DESC)` — powers scenario-filtered dashboard charts.
  - `idx_obs_time_range`: `(interval_start, interval_end)` — powers cross-junction comparisons within a selected period.
  - `idx_obs_congestion`: `(congestion_level, interval_start DESC)` — powers congestion hotspot filtering.
- **Relationships:**
  - Many-to-one (`N:1`) with `junctions`.
  - Many-to-one (`N:1`) with `simulation_scenarios` (optional for future real data, mandatory for simulated data).
  - One-to-many (`1:N`, typically `1:7`) with `observation_vehicle_counts`.
  - One-to-many (`1:N`, typically `1:3`) with `turning_movements`.

---

### 4.5 `observation_vehicle_counts`

**Purpose:** Stores the disaggregated vehicle count per vehicle category for each `traffic_observations` interval, avoiding wide columns and ensuring all seven categories map cleanly to `vehicle_categories`.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique breakdown row identifier |
| `observation_id` | `UUID` | `NOT NULL` | — | `FK -> traffic_observations(id) ON DELETE CASCADE` | Parent observation interval |
| `vehicle_category_id` | `UUID` | `NOT NULL` | — | `FK -> vehicle_categories(id) ON DELETE RESTRICT` | Vehicle category reference |
| `vehicle_count` | `INTEGER` | `NOT NULL` | `0` | `CHECK (vehicle_count >= 0)` | Observed/simulated count for this category in interval |
| `pcu_equivalent` | `NUMERIC(10,2)` | `NOT NULL` | `0.00` | `CHECK (pcu_equivalent >= 0)` | `vehicle_count * pcu_factor` at time of recording |

- **Unique Constraints:** `uq_obs_vehicle_counts_pair (observation_id, vehicle_category_id)` — prevents recording the same category twice for one observation interval.
- **Indexes:**
  - Primary key index on `(id)`.
  - Unique index on `(observation_id, vehicle_category_id)` (supports lookup by observation).
  - `idx_ovc_category_obs` on `(vehicle_category_id, observation_id)` (supports fast category distribution aggregations).
- **Relationships:**
  - Many-to-one (`N:1`) with `traffic_observations`.
  - Many-to-one (`N:1`) with `vehicle_categories`.

---

### 4.6 `turning_movements`

**Purpose:** Stores directional vehicle movement counts (`left`, `right`, `straight`) for each `traffic_observations` interval.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique turning movement row identifier |
| `observation_id` | `UUID` | `NOT NULL` | — | `FK -> traffic_observations(id) ON DELETE CASCADE` | Parent observation interval |
| `movement_type` | `VARCHAR(16)` | `NOT NULL` | — | `CHECK (movement_type IN ('left', 'right', 'straight'))` | Turning movement classification |
| `vehicle_count` | `INTEGER` | `NOT NULL` | `0` | `CHECK (vehicle_count >= 0)` | Number of vehicles performing this movement in interval |

- **Unique Constraints:** `uq_turning_movements_pair (observation_id, movement_type)` — ensures at most one `left`, one `right`, and one `straight` row per observation interval.
- **Indexes:**
  - Primary key index on `(id)`.
  - Unique index on `(observation_id, movement_type)`.
  - `idx_turning_movement_type` on `(movement_type, observation_id)` — supports directional movement aggregations across periods.
- **Relationships:**
  - Many-to-one (`N:1`) with `traffic_observations`.

*(Design note: Turning movements are modeled at the junction-interval level rather than per `(observation, category, movement)` by default so data volume stays compact `3 rows/interval` instead of `21 rows/interval`. If future CV/sensor feeds classify turning movements by vehicle class, an optional nullable `vehicle_category_id` FK can be added without breaking aggregate queries.)*

---

### 4.7 `traffic_forecasts`

**Purpose:** Stores short-term predicted traffic volumes and congestion metrics for future time intervals, completely isolated from `traffic_observations` and explicitly flagged as predicted data.

| Column | PostgreSQL Type | Nullable | Default | Key / Constraints | Description |
| --- | --- | --- | --- | --- | --- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` | Unique forecast identifier |
| `junction_id` | `UUID` | `NOT NULL` | — | `FK -> junctions(id) ON DELETE RESTRICT` | Target junction for forecast |
| `scenario_id` | `UUID` | `NULL` | `NULL` | `FK -> simulation_scenarios(id) ON DELETE RESTRICT` | Scenario used as forecast basis (if simulated) |
| `vehicle_category_id` | `UUID` | `NULL` | `NULL` | `FK -> vehicle_categories(id) ON DELETE RESTRICT` | Optional category-level forecast (`NULL` = total all-vehicle forecast) |
| `target_interval_start` | `TIMESTAMPTZ` | `NOT NULL` | — | — | Future bucket start (UTC) |
| `target_interval_end` | `TIMESTAMPTZ` | `NOT NULL` | — | `CHECK (target_interval_end > target_interval_start)` | Future bucket end (UTC) |
| `horizon_minutes` | `SMALLINT` | `NOT NULL` | — | `CHECK (horizon_minutes > 0 AND horizon_minutes <= 1440)` | Lead time from `forecast_generated_at` to `target_interval_start` |
| `predicted_vehicle_count` | `INTEGER` | `NOT NULL` | — | `CHECK (predicted_vehicle_count >= 0)` | Forecasted vehicle count for interval |
| `predicted_pcu` | `NUMERIC(10,2)` | `NULL` | `NULL` | `CHECK (predicted_pcu IS NULL OR predicted_pcu >= 0)` | Forecasted PCU load |
| `predicted_congestion_index` | `NUMERIC(5,4)` | `NOT NULL` | `0.0000` | `CHECK (predicted_congestion_index >= 0)` | Forecasted volume-to-capacity ratio |
| `predicted_congestion_level` | `VARCHAR(16)` | `NOT NULL` | `'low'` | `CHECK (predicted_congestion_level IN ('low', 'moderate', 'high', 'severe'))` | Forecasted congestion tier |
| `confidence_lower` | `INTEGER` | `NULL` | `NULL` | `CHECK (confidence_lower IS NULL OR confidence_lower >= 0)` | Lower bound of prediction interval |
| `confidence_upper` | `INTEGER` | `NULL` | `NULL` | `CHECK (confidence_upper IS NULL OR confidence_upper >= COALESCE(confidence_lower, 0))` | Upper bound of prediction interval |
| `confidence_score` | `NUMERIC(4,3)` | `NULL` | `NULL` | `CHECK (confidence_score IS NULL OR (confidence_score >= 0 AND confidence_score <= 1))` | Normalized model confidence (`0.000`–`1.000`) |
| `model_name` | `VARCHAR(64)` | `NOT NULL` | — | — | Forecasting model identifier (e.g., `weighted_moving_avg`) |
| `model_version` | `VARCHAR(32)` | `NOT NULL` | `'v1'` | — | Model revision tag |
| `forecast_generated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | `CHECK (target_interval_start >= forecast_generated_at)` | Timestamp when forecast was generated |
| `is_predicted` | `BOOLEAN` | `NOT NULL` | `true` | `CHECK (is_predicted = true)` | Structural guard ensuring forecast rows are always flagged as predicted |
| `is_simulated_basis` | `BOOLEAN` | `NOT NULL` | `true` | — | Indicates whether forecast was trained/derived from simulated observations |

- **Check Constraints:**
  - `chk_forecasts_simulated_basis`: `(is_simulated_basis = false AND scenario_id IS NULL) OR (is_simulated_basis = true AND scenario_id IS NOT NULL)`
  - `chk_forecasts_confidence_bounds`: `confidence_lower IS NULL OR confidence_upper IS NULL OR confidence_upper >= confidence_lower`
- **Unique Constraints:**
  - `uq_forecasts_target`: `UNIQUE NULLS NOT DISTINCT (junction_id, scenario_id, vehicle_category_id, model_name, model_version, forecast_generated_at, target_interval_start, target_interval_end)` — prevents duplicate forecasts for the exact same run and target bucket.
- **Indexes:**
  - `idx_forecasts_junction_target`: `(junction_id, target_interval_start ASC, forecast_generated_at DESC)` — powers "latest forecast for next N hours" queries.
  - `idx_forecasts_scenario_target`: `(scenario_id, junction_id, target_interval_start ASC)` — powers scenario-filtered forecast overlay charts.
- **Relationships:**
  - Many-to-one (`N:1`) with `junctions`.
  - Many-to-one (`N:1`) with `simulation_scenarios` (nullable for future real-data forecasts).
  - Many-to-one (`N:1`) with `vehicle_categories` (nullable when forecast represents junction total).

---

## 5. Database Relationships & Mermaid ER Diagram

### 5.1 Entity-Relationship Diagram

```mermaid
erDiagram
    JUNCTIONS {
        uuid id PK
        varchar code UK
        varchar name
        varchar corridor
        varchar city
        numeric latitude
        numeric longitude
        varchar junction_type
        smallint lane_count
        integer hourly_capacity_pcu
        boolean is_active
        varchar external_ref_code UK
    }

    VEHICLE_CATEGORIES {
        uuid id PK
        varchar code UK
        varchar name UK
        numeric pcu_factor
        smallint display_order UK
    }

    SIMULATION_SCENARIOS {
        uuid id PK
        varchar code UK
        varchar name
        varchar scenario_type
        smallint interval_minutes
        timestamptz window_start
        timestamptz window_end
        jsonb parameters
        boolean is_default
        boolean is_active
    }

    TRAFFIC_OBSERVATIONS {
        uuid id PK
        uuid junction_id FK
        uuid scenario_id FK
        varchar data_source
        boolean is_simulated
        timestamptz interval_start
        timestamptz interval_end
        smallint interval_minutes
        integer total_vehicles
        numeric total_pcu
        numeric avg_speed_kmh
        numeric congestion_index
        varchar congestion_level
    }

    OBSERVATION_VEHICLE_COUNTS {
        uuid id PK
        uuid observation_id FK
        uuid vehicle_category_id FK
        integer vehicle_count
        numeric pcu_equivalent
    }

    TURNING_MOVEMENTS {
        uuid id PK
        uuid observation_id FK
        varchar movement_type
        integer vehicle_count
    }

    TRAFFIC_FORECASTS {
        uuid id PK
        uuid junction_id FK
        uuid scenario_id FK
        uuid vehicle_category_id FK
        timestamptz target_interval_start
        timestamptz target_interval_end
        smallint horizon_minutes
        integer predicted_vehicle_count
        numeric predicted_pcu
        numeric predicted_congestion_index
        varchar predicted_congestion_level
        integer confidence_lower
        integer confidence_upper
        numeric confidence_score
        varchar model_name
        varchar model_version
        timestamptz forecast_generated_at
        boolean is_predicted
        boolean is_simulated_basis
    }

    JUNCTIONS ||--o{ TRAFFIC_OBSERVATIONS : "records"
    SIMULATION_SCENARIOS |o--o{ TRAFFIC_OBSERVATIONS : "generates"
    TRAFFIC_OBSERVATIONS ||--|{ OBSERVATION_VEHICLE_COUNTS : "breaks down by category"
    VEHICLE_CATEGORIES ||--o{ OBSERVATION_VEHICLE_COUNTS : "classifies"
    TRAFFIC_OBSERVATIONS ||--|{ TURNING_MOVEMENTS : "breaks down by direction"
    JUNCTIONS ||--o{ TRAFFIC_FORECASTS : "forecasts for"
    SIMULATION_SCENARIOS |o--o{ TRAFFIC_FORECASTS : "informs"
    VEHICLE_CATEGORIES |o--o{ TRAFFIC_FORECASTS : "optionally scopes"
```

### 5.2 Relationship & Cardinality Explanations

| Parent | Child | Cardinality | FK Column | Delete Rule | Explanation |
| --- | --- | --- | --- | --- | --- |
| `junctions` | `traffic_observations` | `1 : N` (`0..*`) | `junction_id` | `RESTRICT` | Each junction accumulates many time-interval observations; junctions with historical data cannot be silently deleted. |
| `simulation_scenarios` | `traffic_observations` | `0..1 : N` (`0..*`) | `scenario_id` | `RESTRICT` | Every simulated observation must reference its generating scenario; future real-world observations leave `scenario_id` as `NULL`. |
| `traffic_observations` | `observation_vehicle_counts` | `1 : N` (`1..7`) | `observation_id` | `CASCADE` | Each observation interval breaks down into up to 7 rows (one per vehicle category). Deleting an observation cleans up its child category counts. |
| `vehicle_categories` | `observation_vehicle_counts` | `1 : N` (`0..*`) | `vehicle_category_id` | `RESTRICT` | Each category count references one of the 7 master vehicle classes. |
| `traffic_observations` | `turning_movements` | `1 : N` (`1..3`) | `observation_id` | `CASCADE` | Each observation interval breaks down into `left`, `right`, and `straight` movement rows. Deleting an observation cleans up its child movement counts. |
| `junctions` | `traffic_forecasts` | `1 : N` (`0..*`) | `junction_id` | `RESTRICT` | Each junction can have multiple short-term future interval forecasts across models and generation timestamps. |
| `simulation_scenarios` | `traffic_forecasts` | `0..1 : N` (`0..*`) | `scenario_id` | `RESTRICT` | Forecasts derived from simulated baselines reference the originating scenario; real-data forecasts leave it `NULL`. |
| `vehicle_categories` | `traffic_forecasts` | `0..1 : N` (`0..*`) | `vehicle_category_id` | `RESTRICT` | Forecasts are junction-total when `NULL`, or category-specific when referencing a vehicle category. |

### 5.3 Primary Keys & Foreign Keys Strategy

- **Surrogate `UUID` Primary Keys (`gen_random_uuid()`):** Used across all seven tables so every entity has an immutable, globally unique identifier compatible with Supabase PostgREST / `@supabase/supabase-js` without exposing sequential integer guesses in URLs.
- **Natural Unique Keys:** Business identifiers (`junctions.code`, `vehicle_categories.code`, `simulation_scenarios.code`) remain `UNIQUE` for clean lookups, seed/simulation idempotency, and readable API query parameters.
- **Referential Integrity Actions:** Master/dimension tables (`junctions`, `vehicle_categories`, `simulation_scenarios`) use `ON DELETE RESTRICT` to protect analytical integrity; dependent breakdown tables (`observation_vehicle_counts`, `turning_movements`) use `ON DELETE CASCADE` since they are strictly owned by a parent `traffic_observations` interval.

---

## 6. Normalization & Integrity Rules

### 6.1 Normalization Decisions (3NF + Controlled Analytics Summary)

- **1NF:** All attributes are atomic; the 7 vehicle categories and 3 turning directions are modeled as normalized rows in `observation_vehicle_counts` and `turning_movements` rather than repeating column groups.
- **2NF:** All non-key columns depend on the entire primary key (and composite natural keys like `(observation_id, vehicle_category_id)` have no partial dependencies).
- **3NF:** Junction geometry/capacity lives only in `junctions`, category PCU weights live only in `vehicle_categories`, and scenario configuration lives only in `simulation_scenarios`.
- **Intentional Controlled Denormalization:** `total_vehicles`, `total_pcu`, `congestion_index`, and `congestion_level` are stored on `traffic_observations` alongside the detailed rows in `observation_vehicle_counts`.
  - **Justification:** Time-series line charts, peak-hour scans, and multi-junction comparisons read `traffic_observations` directly without scanning 7× more child rows on every request.
  - **Consistency Guarantee (MVP Trigger-Free Approach):** To keep the initial PostgreSQL schema simple and free of triggers or complex PL/pgSQL functions, the Express.js backend ingestion/simulation service computes `total_vehicles`, `total_pcu`, `congestion_index`, and `congestion_level` from the category breakdown before/during transactional writes and verifies volume conservation (`SUM(observation_vehicle_counts.vehicle_count) = total_vehicles` and `SUM(turning_movements.vehicle_count) = total_vehicles`). A database trigger or RPC can be added later if multiple external writers are introduced.

### 6.2 How Duplicate & Inconsistent Records Are Prevented

1. **Duplicate Observation Intervals:** `UNIQUE NULLS NOT DISTINCT (junction_id, scenario_id, data_source, interval_start, interval_end)` guarantees that re-running a simulation or ingesting sensor data cannot insert two records for the same junction, scenario, source, and time window—even when `scenario_id` is `NULL` for future real data.
2. **Duplicate Category/Movement Breakdowns:** `UNIQUE (observation_id, vehicle_category_id)` and `UNIQUE (observation_id, movement_type)` ensure each observation has at most one count per vehicle category and one count per movement direction.
3. **Half-Open Interval Discipline:** Every bucket represents `[interval_start, interval_end)` with `interval_end = interval_start + make_interval(mins => interval_minutes)`. Adjacent 15-minute intervals (`08:00–08:15`, `08:15–08:30`) never overlap or leave boundary gaps.
4. **Cross-Table Volume Conservation Rule:** In any complete observation interval, total turning movements (`left + right + straight`) must equal `total_vehicles` (sum of the 7 vehicle categories). This should be enforced in the simulation generator and verified by a database validation check or test assertion in Phase 2.
5. **Provenance Guardrails:** Database `CHECK` constraints forbid `is_simulated = true` without a valid `scenario_id` and forbid `traffic_forecasts` rows with `is_predicted = false`.

---

## 7. Indexing Strategy

Indexes are designed specifically around dashboard read patterns and Supabase PostgreSQL query performance (note: `PRIMARY KEY` and `UNIQUE` constraints automatically create supporting B-tree indexes and are not duplicated as separate `CREATE INDEX` statements):

| Table | Index Definition (Conceptual Columns) | Queries Accelerated |
| --- | --- | --- |
| `traffic_observations` | `(junction_id, interval_start DESC)` | Single-junction historical time series, peak-hour scans, period totals |
| `traffic_observations` | `(scenario_id, junction_id, interval_start DESC)` | Scenario-filtered dashboard views and multi-junction comparisons |
| `traffic_observations` | `(interval_start, interval_end)` | Cross-junction snapshot queries for a selected date/time range |
| `traffic_observations` | `(congestion_level, interval_start DESC)` | Filtering severe/high congestion intervals |
| `observation_vehicle_counts` | `(observation_id, vehicle_category_id)` (Unique) | Fetching category breakdown for an interval; join from observations |
| `observation_vehicle_counts` | `(vehicle_category_id, observation_id)` | Category-level share/distribution rollups across junctions |
| `turning_movements` | `(observation_id, movement_type)` (Unique) | Fetching left/right/straight breakdown for an interval |
| `turning_movements` | `(movement_type, observation_id)` | Movement-type totals across time windows |
| `traffic_forecasts` | `(junction_id, target_interval_start ASC, forecast_generated_at DESC)` | Retrieving latest short-term forecast intervals per junction |
| `traffic_forecasts` | `(scenario_id, junction_id, target_interval_start ASC)` | Overlaying simulated forecasts onto scenario charts |
| `junctions` | `(is_active, name) WHERE is_active = true` | Active junction dropdowns and map pins |
| `simulation_scenarios` | `(is_default) WHERE is_default = true` (Unique) | Selecting the default demo scenario on initial page load |

---

## 8. Validation Against Analytics Use Cases

Every core TrafficPulse use case maps directly onto the schema without expensive workarounds:

| # | Use Case | Tables Used | How the Schema Supports It |
| --- | --- | --- | --- |
| 1 | **Total vehicle count at a junction during a selected period** | `traffic_observations`, `junctions` | Filter `traffic_observations` by `junction_id`, `scenario_id`, and `interval_start >= period_start AND interval_end <= period_end`, then sum `total_vehicles` using `(scenario_id, junction_id, interval_start DESC)`. |
| 2 | **Vehicle category distribution** | `traffic_observations`, `observation_vehicle_counts`, `vehicle_categories` | Join `traffic_observations` (filtered by junction/period/scenario) to `observation_vehicle_counts` and `vehicle_categories`; group by `vehicle_categories.code, name, display_order` and sum `vehicle_count`. |
| 3 | **Traffic volume across multiple junctions** | `junctions`, `traffic_observations` | Group `traffic_observations` by `junction_id` over `[period_start, period_end)` for a given `scenario_id`, summing `total_vehicles` and `total_pcu`, joined to `junctions` for names and coordinates. |
| 4 | **Left, right, and straight movement analysis** | `traffic_observations`, `turning_movements` | Join filtered `traffic_observations` to `turning_movements` and group by `movement_type` (`left`, `right`, `straight`) to compute counts and percentage shares. |
| 5 | **Hourly and daily traffic trends** | `traffic_observations` | Bucket `interval_start` (converted to target timezone such as `Asia/Kolkata`) using time truncation (`hour` or `day`) and aggregate `SUM(total_vehicles)` and `AVG(congestion_index)`. |
| 6 | **Peak-hour identification** | `traffic_observations`, `junctions` | Aggregate observations into 1-hour buckets (or rolling 4 × 15-minute windows) per junction/day and rank descending by `SUM(total_vehicles)` or `AVG(congestion_index)` to surface morning/evening peak hours. |
| 7 | **Comparison of different junctions** | `junctions`, `traffic_observations` | Filter `traffic_observations` where `junction_id IN (...)` over matching time windows and `scenario_id`, returning side-by-side `total_vehicles`, `total_pcu`, `avg_speed_kmh`, and `congestion_level`. |
| 8 | **Forecasted traffic volume for future intervals** | `traffic_forecasts`, `junctions`, `vehicle_categories` | Query `traffic_forecasts` for `junction_id`, `scenario_id`, and `target_interval_start > now()` (or after last observation), selecting the most recent `forecast_generated_at` per target bucket. |
| 9 | **Congestion indicator calculation** | `traffic_observations`, `observation_vehicle_counts`, `vehicle_categories`, `junctions` | Multiply category counts by `pcu_factor` to get `total_pcu`, scale `junctions.hourly_capacity_pcu` by `(interval_minutes / 60.0)`, compute `congestion_index = total_pcu / interval_capacity_pcu`, and map to `low`, `moderate`, `high`, or `severe`. |
| 10 | **Filtering observations by simulation scenario** | `simulation_scenarios`, `traffic_observations`, `traffic_forecasts` | Filter all observation and forecast queries by `scenario_id` (defaulting to `simulation_scenarios.is_default = true`), returning scenario metadata so the UI displays the active simulation context. |
| 11 | **Retrieving historical data for dashboard charts** | `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, `traffic_forecasts` | Separate lightweight queries (or database views/RPCs in Phase 2) return time-series buckets (`traffic_observations`), category shares (`observation_vehicle_counts`), movement split (`turning_movements`), and future overlay (`traffic_forecasts`). |

---

## 9. Simulation & Forecast Data Handling

- **Clear Identification in Every Payload:**
  - Backend API responses built on this schema must forward `is_simulated`, `data_source`, and `scenario` metadata from `traffic_observations` / `simulation_scenarios`, and `is_predicted` + `is_simulated_basis` + `model_name` from `traffic_forecasts`.
  - No generated or benchmark-inspired dataset may be presented as live or official Bengaluru traffic authority sensor data.
- **Congestion Indicator Formula (Conceptual):**
  - Interval capacity in PCUs: `interval_capacity_pcu = hourly_capacity_pcu * (interval_minutes / 60.0)`
  - Congestion index (Volume-to-Capacity ratio): `congestion_index = total_pcu / interval_capacity_pcu`
  - Illustrative tier thresholds (to be finalized in Phase 2):
    - `low`: `congestion_index < 0.50`
    - `moderate`: `0.50 <= congestion_index < 0.80`
    - `high`: `0.80 <= congestion_index < 1.00`
    - `severe`: `congestion_index >= 1.00`
- **Preventing Observation/Forecast Leakage:**
  - Because `traffic_observations` and `traffic_forecasts` are physically separate tables, aggregate historical queries can never accidentally sum forecasted vehicles into observed totals. When the dashboard plots an observed-plus-forecast timeline, both series remain distinguishable (`is_predicted = false` vs `true`).

---

## 10. Example Conceptual Records (Simulated Demo Illustration)

> **Disclaimer:** The rows below are purely illustrative conceptual examples of simulated data—not real Bengaluru measurements and not executable seed data.

1. **`junctions` (1 conceptual record):**
   - `code`: `"BLR-SLK-01"`, `name`: `"Silk Board Junction (Simulated Demo)"`, `corridor`: `"Outer Ring Road / Hosur Road"`, `city`: `"Bengaluru"`, `latitude`: `12.917650`, `longitude`: `77.623820`, `junction_type`: `"flyover_interchange"`, `lane_count`: `8`, `hourly_capacity_pcu`: `4200`
2. **`simulation_scenarios` (1 conceptual record):**
   - `code`: `"sim-weekday-peak-v1"`, `name`: `"Weekday Morning & Evening Peak (Simulated)"`, `scenario_type`: `"peak_surge"`, `interval_minutes`: `15`, `is_default`: `true`
3. **`traffic_observations` (1 interval header):**
   - `junction_id` -> `BLR-SLK-01`, `scenario_id` -> `sim-weekday-peak-v1`, `data_source`: `"simulated"`, `is_simulated`: `true`, `interval_start`: `"2026-12-17T03:30:00Z"` (09:00 IST), `interval_end`: `"2026-12-17T03:45:00Z"` (09:15 IST), `interval_minutes`: `15`, `total_vehicles`: `1050`, `total_pcu`: `963.75`, `avg_speed_kmh`: `14.50`, `congestion_index`: `0.9179`, `congestion_level`: `"high"`
4. **`observation_vehicle_counts` (7 rows linked to the observation above, summing to `1050` vehicles and `963.75` PCU):**
   - `car`: `320` (`320.00` PCU) | `two_wheeler`: `440` (`220.00` PCU) | `three_wheeler`: `150` (`120.00` PCU) | `bus`: `40` (`120.00` PCU) | `lcv`: `50` (`75.00` PCU) | `truck`: `35` (`105.00` PCU) | `bicycle`: `15` (`3.75` PCU)
5. **`turning_movements` (3 rows linked to the same observation, summing to `1050`):**
   - `straight`: `590` | `left`: `260` | `right`: `200`
6. **`traffic_forecasts` (1 future interval prediction):**
   - `junction_id` -> `BLR-SLK-01`, `scenario_id` -> `sim-weekday-peak-v1`, `vehicle_category_id`: `NULL` (aggregate), `target_interval_start`: `"2026-12-17T04:00:00Z"`, `target_interval_end`: `"2026-12-17T04:15:00Z"`, `horizon_minutes`: `30`, `predicted_vehicle_count`: `1115`, `predicted_congestion_index`: `0.9810`, `predicted_congestion_level`: `"high"`, `confidence_lower`: `1040`, `confidence_upper`: `1190`, `confidence_score`: `0.860`, `model_name`: `"baseline_seasonal_ewma"`, `model_version`: `"v1"`, `is_predicted`: `true`, `is_simulated_basis`: `true`

---

## 11. Implementation Decisions, Security & Remaining Questions

### 11.1 MVP Implementation Decisions (Applied in Phase 2 Migration)

1. **Migration & Reference Seed Files:** Initial DDL is implemented in `supabase/migrations/20261217000100_initial_trafficpulse_schema.sql` using built-in `gen_random_uuid()` (no extra UUID extensions required). Static lookup data for the seven canonical vehicle categories is placed in `supabase/seed.sql` using idempotent `ON CONFLICT (code) DO UPDATE` without any simulated traffic observations.
2. **Observation Interval Granularity:** Default `interval_minutes` is `15` (supporting `5, 10, 15, 30, 60` in `simulation_scenarios` and `1..1440` in `traffic_observations`), with immutable duration validation via `EXTRACT(EPOCH FROM (interval_end - interval_start)) = (interval_minutes * 60)`.
3. **Summary Column Consistency Without Triggers:** `total_vehicles`, `total_pcu`, `congestion_index`, and `congestion_level` remain on `traffic_observations` for fast dashboard reads and are kept consistent by the backend ingestion layer rather than PostgreSQL triggers.
4. **PostgreSQL 15+ Null-Safe Uniqueness:** `UNIQUE NULLS NOT DISTINCT` is used on `traffic_observations` and `traffic_forecasts` so nullable `scenario_id` and `vehicle_category_id` values still prevent duplicate rows.
5. **Turning Movement Granularity:** Modeled at junction-interval level (`left`, `right`, `straight`, 3 rows per observation) for MVP simplicity.

### 11.2 Supabase Security & Row-Level Security (RLS)

- **RLS Enabled Across All 7 Tables:** `junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, and `traffic_forecasts` all have `ENABLE ROW LEVEL SECURITY` active.
- **Backend-Only Access Model:** The Node.js / Express.js backend connects server-side using `SUPABASE_SERVICE_ROLE_KEY` (which bypasses RLS) and exposes controlled REST endpoints. The frontend does **not** connect directly to Supabase for MVP.
- **No Permissive Public Policies:** No `anon` or `authenticated` read/write policies are defined in the initial migration, resulting in safe default-deny behavior via Supabase PostgREST.
- **Credential Hygiene:** `SUPABASE_SERVICE_ROLE_KEY` grants unrestricted administrative access that bypasses RLS and must **never** be exposed to frontend bundles, client-side environment variables, or version control.

### 11.3 Remaining Open Questions for Subsequent Phases

1. **Final Congestion Thresholds & PCU Tuning:** Confirm whether the seeded PCU weights (`1.00`, `0.50`, `0.80`, `3.00`, `1.50`, `3.00`, `0.25`) and backend tier cutoffs (`0.50 / 0.80 / 1.00`) require calibration before simulation generation.
2. **Direct Frontend Read Views (Optional Future Change):** If direct client-side Supabase reads are ever introduced later, add explicit read-only (`SELECT`) RLS policies on non-sensitive tables only—never permissive public write policies.
3. **Time Zone Bucketing:** Confirm that `Asia/Kolkata` (`IST`) aggregation remains sufficient for all demo junctions without a per-junction `timezone` column.

### 11.4 Live Database Setup & Verification Status (Phase 3)

Verified directly against the live TrafficPulse Supabase project (`demo-project`, project ref `bcvseouobwiuuocqgkng`, `https://bcvseouobwiuuocqgkng.supabase.co`) via `npx supabase` (`3.7.0`):

- **PostgreSQL Engine Version:** `PostgreSQL 17.12 on x86_64-pc-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit`.
- **Migration Status:** `20261217000100_initial_trafficpulse_schema.sql` applied via `npx supabase db push --remote` and verified in remote migration history (`local: 20261217000100`, `remote: 20261217000100`).
- **Tables Verified (7/7 in `public`):** `junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, and `traffic_forecasts`.
- **Constraints & Indexes Verified:** All primary keys, foreign keys, check constraints, unique constraints, partial unique indexes, and analytics indexes were verified in `pg_constraint` and `pg_index`, including PostgreSQL 17 `UNIQUE NULLS NOT DISTINCT` support (`indnullsnotdistinct = true` on `uq_observations_natural_key` and `uq_forecasts_target`).
- **RLS & Security Verification:** `relrowsecurity = true` verified on all 7 tables with `0` rows in `pg_policies` for `public` (default-deny for `anon` and `authenticated`; backend-only `service_role` access). `supabase db advisors --remote` reported zero issues on any TrafficPulse table (only Supabase's pre-installed `public.rls_auto_enable()` helper appeared as a default project `WARN`).
- **Seed Status:** `supabase/seed.sql` executed twice idempotently; `vehicle_categories` contains the exact `7` expected rows (`car`, `two_wheeler`, `three_wheeler`, `bus`, `lcv`, `truck`, `bicycle`), and all other six tables remain at `0` rows (no simulated observations generated yet).
- **Issues Encountered During Setup:** Initial plugin OAuth sign-in failed with `{"message":"Unrecognized client_id"}` from `api.supabase.com`, so database setup switched cleanly to the official Supabase CLI workflow (`npx supabase login` + `npx supabase link --project-ref bcvseouobwiuuocqgkng`).
- **Remaining Manual Setup:** Populate local `.env` (untracked, never committed) with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` when initializing the Express backend on `harsha-backend`.

---

## 12. Future Extensibility

- **Real Sensor / Computer Vision Integration:** Future CCTV/CV or loop-detector pipelines can insert into `traffic_observations` with `is_simulated = false`, `data_source = 'cv_pipeline'` (or `'sensor'`), and `scenario_id = NULL`, using `junctions.external_ref_code` to map camera/sensor IDs.
- **Approach-Level Movements:** If four-arm directional flows (e.g., `Northbound -> Left`) are needed later, an `approach_direction` column (`N`, `S`, `E`, `W`) can be added to `turning_movements` with an updated unique constraint.
- **Corridor & Zone Analytics:** A `corridors` or `zones` table can be introduced later and linked from `junctions` without modifying observation or forecast tables.
- **Python ML Forecasting Pipelines:** The `traffic_forecasts` table already supports `model_name`, `model_version`, `horizon_minutes`, and optional `vehicle_category_id`, allowing a future Python ML service (`vishwa-ml-llm-automation`) to write multi-horizon and per-category predictions cleanly alongside baseline forecasts.
