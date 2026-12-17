-- ============================================================================
-- TrafficPulse | Phase 2: Initial Supabase PostgreSQL Schema
-- Migration: 20261217000100_initial_trafficpulse_schema.sql
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Notes:
-- - Purely additive initial schema; no destructive DROP statements.
-- - Uses built-in gen_random_uuid() (PostgreSQL 13+), so no extra UUID
--   extension is required.
-- - Enables Row Level Security (RLS) on all public tables with default-deny
--   for anon/authenticated roles; the Express.js backend accesses Supabase
--   server-side using SUPABASE_SERVICE_ROLE_KEY.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. junctions
-- ----------------------------------------------------------------------------
CREATE TABLE public.junctions (
    id                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    code                VARCHAR(32)  NOT NULL,
    name                VARCHAR(120) NOT NULL,
    corridor            VARCHAR(120)     NULL,
    city                VARCHAR(80)  NOT NULL DEFAULT 'Bengaluru',
    latitude            NUMERIC(9,6) NOT NULL,
    longitude           NUMERIC(9,6) NOT NULL,
    junction_type       VARCHAR(32)  NOT NULL DEFAULT 'signalized_4way',
    lane_count          SMALLINT     NOT NULL DEFAULT 4,
    hourly_capacity_pcu INTEGER      NOT NULL,
    is_active           BOOLEAN      NOT NULL DEFAULT true,
    external_ref_code   VARCHAR(64)      NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT pk_junctions PRIMARY KEY (id),
    CONSTRAINT uq_junctions_code UNIQUE (code),
    CONSTRAINT chk_junctions_latitude CHECK (latitude BETWEEN -90 AND 90),
    CONSTRAINT chk_junctions_longitude CHECK (longitude BETWEEN -180 AND 180),
    CONSTRAINT chk_junctions_type CHECK (
        junction_type IN (
            'signalized_4way',
            'signalized_3way',
            'roundabout',
            'flyover_interchange',
            'other'
        )
    ),
    CONSTRAINT chk_junctions_lane_count CHECK (lane_count > 0),
    CONSTRAINT chk_junctions_capacity CHECK (hourly_capacity_pcu > 0)
);

CREATE UNIQUE INDEX uq_junctions_external_ref
    ON public.junctions (external_ref_code)
    WHERE external_ref_code IS NOT NULL;

CREATE INDEX idx_junctions_active
    ON public.junctions (name)
    WHERE is_active = true;

-- ----------------------------------------------------------------------------
-- 2. vehicle_categories
-- ----------------------------------------------------------------------------
CREATE TABLE public.vehicle_categories (
    id            UUID         NOT NULL DEFAULT gen_random_uuid(),
    code          VARCHAR(32)  NOT NULL,
    name          VARCHAR(64)  NOT NULL,
    pcu_factor    NUMERIC(4,2) NOT NULL,
    display_order SMALLINT     NOT NULL,
    description   TEXT             NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT pk_vehicle_categories PRIMARY KEY (id),
    CONSTRAINT uq_vehicle_categories_code UNIQUE (code),
    CONSTRAINT uq_vehicle_categories_name UNIQUE (name),
    CONSTRAINT uq_vehicle_categories_order UNIQUE (display_order),
    CONSTRAINT chk_vehicle_categories_code CHECK (
        code IN (
            'car',
            'bus',
            'truck',
            'three_wheeler',
            'two_wheeler',
            'lcv',
            'bicycle'
        )
    ),
    CONSTRAINT chk_vehicle_categories_pcu CHECK (pcu_factor > 0),
    CONSTRAINT chk_vehicle_categories_order CHECK (display_order BETWEEN 1 AND 20)
);

-- ----------------------------------------------------------------------------
-- 3. simulation_scenarios
-- ----------------------------------------------------------------------------
CREATE TABLE public.simulation_scenarios (
    id               UUID         NOT NULL DEFAULT gen_random_uuid(),
    code             VARCHAR(48)  NOT NULL,
    name             VARCHAR(120) NOT NULL,
    description      TEXT         NOT NULL,
    scenario_type    VARCHAR(32)  NOT NULL DEFAULT 'baseline',
    interval_minutes SMALLINT     NOT NULL DEFAULT 15,
    window_start     TIMESTAMPTZ  NOT NULL,
    window_end       TIMESTAMPTZ  NOT NULL,
    parameters       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    is_default       BOOLEAN      NOT NULL DEFAULT false,
    is_active        BOOLEAN      NOT NULL DEFAULT true,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT pk_simulation_scenarios PRIMARY KEY (id),
    CONSTRAINT uq_simulation_scenarios_code UNIQUE (code),
    CONSTRAINT chk_scenarios_type CHECK (
        scenario_type IN (
            'baseline',
            'peak_surge',
            'weekend',
            'weather_disruption',
            'event_impact',
            'custom'
        )
    ),
    CONSTRAINT chk_scenarios_interval_minutes CHECK (
        interval_minutes IN (5, 10, 15, 30, 60)
    ),
    CONSTRAINT chk_scenarios_window_order CHECK (window_end > window_start)
);

CREATE UNIQUE INDEX uq_simulation_scenarios_single_default
    ON public.simulation_scenarios (is_default)
    WHERE is_default = true;

CREATE INDEX idx_scenarios_active
    ON public.simulation_scenarios (created_at DESC)
    WHERE is_active = true;

-- ----------------------------------------------------------------------------
-- 4. traffic_observations
-- ----------------------------------------------------------------------------
CREATE TABLE public.traffic_observations (
    id               UUID          NOT NULL DEFAULT gen_random_uuid(),
    junction_id      UUID          NOT NULL,
    scenario_id      UUID              NULL,
    data_source      VARCHAR(24)   NOT NULL DEFAULT 'simulated',
    is_simulated     BOOLEAN       NOT NULL DEFAULT true,
    interval_start   TIMESTAMPTZ   NOT NULL,
    interval_end     TIMESTAMPTZ   NOT NULL,
    interval_minutes SMALLINT      NOT NULL DEFAULT 15,
    total_vehicles   INTEGER       NOT NULL DEFAULT 0,
    total_pcu        NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    avg_speed_kmh    NUMERIC(5,2)      NULL,
    congestion_index NUMERIC(5,4)  NOT NULL DEFAULT 0.0000,
    congestion_level VARCHAR(16)   NOT NULL DEFAULT 'low',
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),

    CONSTRAINT pk_traffic_observations PRIMARY KEY (id),
    CONSTRAINT fk_observations_junction
        FOREIGN KEY (junction_id) REFERENCES public.junctions (id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_observations_scenario
        FOREIGN KEY (scenario_id) REFERENCES public.simulation_scenarios (id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_observations_natural_key UNIQUE NULLS NOT DISTINCT (
        junction_id,
        scenario_id,
        data_source,
        interval_start,
        interval_end
    ),
    CONSTRAINT chk_observations_data_source CHECK (
        data_source IN ('simulated', 'sensor', 'manual', 'cv_pipeline')
    ),
    CONSTRAINT chk_observations_provenance CHECK (
        (is_simulated = true  AND data_source = 'simulated'  AND scenario_id IS NOT NULL)
        OR
        (is_simulated = false AND data_source <> 'simulated' AND scenario_id IS NULL)
    ),
    CONSTRAINT chk_observations_interval_order CHECK (interval_end > interval_start),
    CONSTRAINT chk_observations_interval_minutes CHECK (
        interval_minutes > 0 AND interval_minutes <= 1440
    ),
    CONSTRAINT chk_observations_interval_duration CHECK (
        EXTRACT(EPOCH FROM (interval_end - interval_start)) = (interval_minutes * 60)
    ),
    CONSTRAINT chk_observations_total_vehicles CHECK (total_vehicles >= 0),
    CONSTRAINT chk_observations_total_pcu CHECK (total_pcu >= 0),
    CONSTRAINT chk_observations_avg_speed CHECK (
        avg_speed_kmh IS NULL OR (avg_speed_kmh >= 0 AND avg_speed_kmh <= 150)
    ),
    CONSTRAINT chk_observations_congestion_index CHECK (congestion_index >= 0),
    CONSTRAINT chk_observations_congestion_level CHECK (
        congestion_level IN ('low', 'moderate', 'high', 'severe')
    )
);

CREATE INDEX idx_obs_junction_time
    ON public.traffic_observations (junction_id, interval_start DESC);

CREATE INDEX idx_obs_scenario_junction_time
    ON public.traffic_observations (scenario_id, junction_id, interval_start DESC);

CREATE INDEX idx_obs_time_range
    ON public.traffic_observations (interval_start, interval_end);

CREATE INDEX idx_obs_congestion
    ON public.traffic_observations (congestion_level, interval_start DESC);

-- ----------------------------------------------------------------------------
-- 5. observation_vehicle_counts
-- ----------------------------------------------------------------------------
CREATE TABLE public.observation_vehicle_counts (
    id                  UUID          NOT NULL DEFAULT gen_random_uuid(),
    observation_id      UUID          NOT NULL,
    vehicle_category_id UUID          NOT NULL,
    vehicle_count       INTEGER       NOT NULL DEFAULT 0,
    pcu_equivalent      NUMERIC(10,2) NOT NULL DEFAULT 0.00,

    CONSTRAINT pk_observation_vehicle_counts PRIMARY KEY (id),
    CONSTRAINT fk_ovc_observation
        FOREIGN KEY (observation_id) REFERENCES public.traffic_observations (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_ovc_vehicle_category
        FOREIGN KEY (vehicle_category_id) REFERENCES public.vehicle_categories (id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_obs_vehicle_counts_pair UNIQUE (observation_id, vehicle_category_id),
    CONSTRAINT chk_ovc_vehicle_count CHECK (vehicle_count >= 0),
    CONSTRAINT chk_ovc_pcu_equivalent CHECK (pcu_equivalent >= 0)
);

CREATE INDEX idx_ovc_category_obs
    ON public.observation_vehicle_counts (vehicle_category_id, observation_id);

-- ----------------------------------------------------------------------------
-- 6. turning_movements
-- ----------------------------------------------------------------------------
CREATE TABLE public.turning_movements (
    id             UUID        NOT NULL DEFAULT gen_random_uuid(),
    observation_id UUID        NOT NULL,
    movement_type  VARCHAR(16) NOT NULL,
    vehicle_count  INTEGER     NOT NULL DEFAULT 0,

    CONSTRAINT pk_turning_movements PRIMARY KEY (id),
    CONSTRAINT fk_turning_observation
        FOREIGN KEY (observation_id) REFERENCES public.traffic_observations (id)
        ON DELETE CASCADE,
    CONSTRAINT uq_turning_movements_pair UNIQUE (observation_id, movement_type),
    CONSTRAINT chk_turning_movement_type CHECK (
        movement_type IN ('left', 'right', 'straight')
    ),
    CONSTRAINT chk_turning_vehicle_count CHECK (vehicle_count >= 0)
);

CREATE INDEX idx_turning_movement_type
    ON public.turning_movements (movement_type, observation_id);

-- ----------------------------------------------------------------------------
-- 7. traffic_forecasts
-- ----------------------------------------------------------------------------
CREATE TABLE public.traffic_forecasts (
    id                         UUID          NOT NULL DEFAULT gen_random_uuid(),
    junction_id                UUID          NOT NULL,
    scenario_id                UUID              NULL,
    vehicle_category_id        UUID              NULL,
    target_interval_start      TIMESTAMPTZ   NOT NULL,
    target_interval_end        TIMESTAMPTZ   NOT NULL,
    horizon_minutes            SMALLINT      NOT NULL,
    predicted_vehicle_count    INTEGER       NOT NULL,
    predicted_pcu              NUMERIC(10,2)     NULL,
    predicted_congestion_index NUMERIC(5,4)  NOT NULL DEFAULT 0.0000,
    predicted_congestion_level VARCHAR(16)   NOT NULL DEFAULT 'low',
    confidence_lower           INTEGER           NULL,
    confidence_upper           INTEGER           NULL,
    confidence_score           NUMERIC(4,3)      NULL,
    model_name                 VARCHAR(64)   NOT NULL,
    model_version              VARCHAR(32)   NOT NULL DEFAULT 'v1',
    forecast_generated_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    is_predicted               BOOLEAN       NOT NULL DEFAULT true,
    is_simulated_basis         BOOLEAN       NOT NULL DEFAULT true,

    CONSTRAINT pk_traffic_forecasts PRIMARY KEY (id),
    CONSTRAINT fk_forecasts_junction
        FOREIGN KEY (junction_id) REFERENCES public.junctions (id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_forecasts_scenario
        FOREIGN KEY (scenario_id) REFERENCES public.simulation_scenarios (id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_forecasts_vehicle_category
        FOREIGN KEY (vehicle_category_id) REFERENCES public.vehicle_categories (id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_forecasts_target UNIQUE NULLS NOT DISTINCT (
        junction_id,
        scenario_id,
        vehicle_category_id,
        model_name,
        model_version,
        forecast_generated_at,
        target_interval_start,
        target_interval_end
    ),
    CONSTRAINT chk_forecasts_interval_order CHECK (
        target_interval_end > target_interval_start
    ),
    CONSTRAINT chk_forecasts_horizon_minutes CHECK (
        horizon_minutes > 0 AND horizon_minutes <= 1440
    ),
    CONSTRAINT chk_forecasts_predicted_count CHECK (predicted_vehicle_count >= 0),
    CONSTRAINT chk_forecasts_predicted_pcu CHECK (
        predicted_pcu IS NULL OR predicted_pcu >= 0
    ),
    CONSTRAINT chk_forecasts_congestion_index CHECK (predicted_congestion_index >= 0),
    CONSTRAINT chk_forecasts_congestion_level CHECK (
        predicted_congestion_level IN ('low', 'moderate', 'high', 'severe')
    ),
    CONSTRAINT chk_forecasts_confidence_lower CHECK (
        confidence_lower IS NULL OR confidence_lower >= 0
    ),
    CONSTRAINT chk_forecasts_confidence_upper CHECK (
        confidence_upper IS NULL OR confidence_upper >= 0
    ),
    CONSTRAINT chk_forecasts_confidence_bounds CHECK (
        confidence_lower IS NULL
        OR confidence_upper IS NULL
        OR confidence_upper >= confidence_lower
    ),
    CONSTRAINT chk_forecasts_confidence_score CHECK (
        confidence_score IS NULL OR (confidence_score >= 0 AND confidence_score <= 1)
    ),
    CONSTRAINT chk_forecasts_future_target CHECK (
        target_interval_start >= forecast_generated_at
    ),
    CONSTRAINT chk_forecasts_is_predicted CHECK (is_predicted = true),
    CONSTRAINT chk_forecasts_simulated_basis CHECK (
        (is_simulated_basis = true  AND scenario_id IS NOT NULL)
        OR
        (is_simulated_basis = false AND scenario_id IS NULL)
    )
);

CREATE INDEX idx_forecasts_junction_target
    ON public.traffic_forecasts (junction_id, target_interval_start ASC, forecast_generated_at DESC);

CREATE INDEX idx_forecasts_scenario_target
    ON public.traffic_forecasts (scenario_id, junction_id, target_interval_start ASC);

-- ----------------------------------------------------------------------------
-- 8. Supabase Row Level Security (RLS)
--
-- Default-deny posture for MVP:
-- - RLS is enabled on every public table so PostgREST anon/authenticated keys
--   cannot read or write tables directly by default.
-- - The Node.js / Express.js backend queries Supabase server-side using
--   SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS) and exposes controlled REST
--   endpoints to the frontend.
-- - No permissive public write or read policies are created here.
-- ----------------------------------------------------------------------------
ALTER TABLE public.junctions                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_categories         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulation_scenarios       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.traffic_observations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.observation_vehicle_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turning_movements          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.traffic_forecasts          ENABLE ROW LEVEL SECURITY;
