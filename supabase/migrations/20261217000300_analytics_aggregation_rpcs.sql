-- ============================================================================
-- TrafficPulse | Phase 4.5: Read-Only Analytics Aggregation RPCs
-- Migration: 20261217000300_analytics_aggregation_rpcs.sql
--
-- Purpose:
--   Executes SQL-level aggregations (overview, junction detail, time-series
--   trends without partial buckets, vehicle category distribution, congestion
--   analysis, and turning movement analysis) directly in PostgreSQL so large
--   observation sets are never pulled raw into Node.js.
--
-- Security:
--   - All functions are STABLE, SECURITY INVOKER, SET search_path = public.
--   - Execute permissions revoked from PUBLIC, anon, and authenticated roles
--     and granted exclusively to service_role.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Overview Analytics
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_overview(
    p_start       TIMESTAMPTZ DEFAULT NULL,
    p_end         TIMESTAMPTZ DEFAULT NULL,
    p_scenario_id UUID        DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
WITH filtered_obs AS (
    SELECT
        o.id,
        o.junction_id,
        o.interval_start,
        o.interval_end,
        o.total_vehicles,
        o.total_pcu,
        o.congestion_index,
        o.congestion_level
    FROM public.traffic_observations o
    WHERE o.is_simulated = true
      AND (p_start IS NULL OR o.interval_start >= p_start)
      AND (p_end IS NULL OR o.interval_end <= p_end)
      AND (p_scenario_id IS NULL OR o.scenario_id = p_scenario_id)
),
summary AS (
    SELECT
        (SELECT COUNT(*)::INTEGER FROM public.junctions WHERE is_active = true) AS total_junctions,
        COUNT(DISTINCT junction_id)::INTEGER AS observed_junction_count,
        COUNT(*)::INTEGER AS total_observations,
        COALESCE(SUM(total_vehicles), 0)::BIGINT AS total_vehicles,
        COALESCE(SUM(total_pcu), 0)::NUMERIC(14,2) AS total_pcu,
        ROUND(AVG(congestion_index), 4) AS average_congestion_index,
        MIN(interval_start) AS dataset_start,
        MAX(interval_end) AS dataset_end
    FROM filtered_obs
),
peak_interval AS (
    SELECT
        o.id AS observation_id,
        o.junction_id,
        j.code AS junction_code,
        j.name AS junction_name,
        o.interval_start,
        o.interval_end,
        o.total_vehicles,
        o.total_pcu,
        o.congestion_index,
        o.congestion_level
    FROM filtered_obs o
    JOIN public.junctions j ON j.id = o.junction_id
    ORDER BY o.total_vehicles DESC, o.total_pcu DESC, o.interval_start ASC
    LIMIT 1
),
most_congested AS (
    SELECT
        j.id AS junction_id,
        j.code AS junction_code,
        j.name AS junction_name,
        j.corridor,
        ROUND(AVG(o.congestion_index), 4) AS average_congestion_index,
        MAX(o.congestion_index) AS max_congestion_index,
        SUM(o.total_vehicles)::BIGINT AS total_vehicles,
        COUNT(*)::INTEGER AS observation_count
    FROM filtered_obs o
    JOIN public.junctions j ON j.id = o.junction_id
    GROUP BY j.id, j.code, j.name, j.corridor
    ORDER BY AVG(o.congestion_index) DESC, MAX(o.congestion_index) DESC, j.code ASC
    LIMIT 1
),
category_totals AS (
    SELECT
        vc.code,
        vc.name,
        vc.display_order,
        COALESCE(SUM(ovc.vehicle_count), 0)::BIGINT AS total_vehicles,
        COALESCE(SUM(ovc.pcu_equivalent), 0)::NUMERIC(14,2) AS pcu_contribution
    FROM public.vehicle_categories vc
    LEFT JOIN public.observation_vehicle_counts ovc
        ON ovc.vehicle_category_id = vc.id
       AND ovc.observation_id IN (SELECT id FROM filtered_obs)
    GROUP BY vc.code, vc.name, vc.display_order
    ORDER BY vc.display_order ASC
)
SELECT jsonb_build_object(
    'total_junctions', s.total_junctions,
    'observed_junction_count', s.observed_junction_count,
    'total_observations', s.total_observations,
    'total_vehicles', s.total_vehicles,
    'total_pcu', s.total_pcu,
    'average_congestion_index', s.average_congestion_index,
    'dataset_start', s.dataset_start,
    'dataset_end', s.dataset_end,
    'peak_traffic_interval', (SELECT to_jsonb(p) FROM peak_interval p),
    'most_congested_junction', (SELECT to_jsonb(m) FROM most_congested m),
    'vehicle_category_distribution', COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'code', ct.code,
                    'name', ct.name,
                    'display_order', ct.display_order,
                    'total_vehicles', ct.total_vehicles,
                    'pcu_contribution', ct.pcu_contribution
                )
                ORDER BY ct.display_order ASC
            )
            FROM category_totals ct
        ),
        '[]'::jsonb
    )
)
FROM summary s;
$$;

-- ----------------------------------------------------------------------------
-- 2. Single-Junction Analytics
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_junction_detail(
    p_junction_id UUID,
    p_start       TIMESTAMPTZ DEFAULT NULL,
    p_end         TIMESTAMPTZ DEFAULT NULL,
    p_scenario_id UUID        DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
WITH filtered_obs AS (
    SELECT
        o.id,
        o.interval_start,
        o.interval_end,
        o.total_vehicles,
        o.total_pcu,
        o.avg_speed_kmh,
        o.congestion_index,
        o.congestion_level
    FROM public.traffic_observations o
    WHERE o.junction_id = p_junction_id
      AND o.is_simulated = true
      AND (p_start IS NULL OR o.interval_start >= p_start)
      AND (p_end IS NULL OR o.interval_end <= p_end)
      AND (p_scenario_id IS NULL OR o.scenario_id = p_scenario_id)
),
summary AS (
    SELECT
        COUNT(*)::INTEGER AS observation_count,
        COALESCE(SUM(total_vehicles), 0)::BIGINT AS total_vehicles,
        COALESCE(SUM(total_pcu), 0)::NUMERIC(14,2) AS total_pcu,
        ROUND(AVG(congestion_index), 4) AS average_congestion_index,
        ROUND(AVG(avg_speed_kmh), 2) AS average_speed_kmh,
        MIN(interval_start) AS dataset_start,
        MAX(interval_end) AS dataset_end
    FROM filtered_obs
),
highest_interval AS (
    SELECT
        id AS observation_id,
        interval_start,
        interval_end,
        total_vehicles,
        total_pcu,
        congestion_index,
        congestion_level,
        avg_speed_kmh
    FROM filtered_obs
    ORDER BY total_vehicles DESC, total_pcu DESC, interval_start ASC
    LIMIT 1
),
lowest_interval AS (
    SELECT
        id AS observation_id,
        interval_start,
        interval_end,
        total_vehicles,
        total_pcu,
        congestion_index,
        congestion_level,
        avg_speed_kmh
    FROM filtered_obs
    ORDER BY total_vehicles ASC, total_pcu ASC, interval_start ASC
    LIMIT 1
),
category_totals AS (
    SELECT
        vc.code,
        vc.name,
        vc.display_order,
        COALESCE(SUM(ovc.vehicle_count), 0)::BIGINT AS total_vehicles,
        COALESCE(SUM(ovc.pcu_equivalent), 0)::NUMERIC(14,2) AS pcu_contribution
    FROM public.vehicle_categories vc
    LEFT JOIN public.observation_vehicle_counts ovc
        ON ovc.vehicle_category_id = vc.id
       AND ovc.observation_id IN (SELECT id FROM filtered_obs)
    GROUP BY vc.code, vc.name, vc.display_order
    ORDER BY vc.display_order ASC
),
movement_totals AS (
    SELECT
        COALESCE(SUM(CASE WHEN tm.movement_type = 'left' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS left_count,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'right' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS right_count,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'straight' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS straight_count,
        COALESCE(SUM(tm.vehicle_count), 0)::BIGINT AS total_movements
    FROM public.turning_movements tm
    WHERE tm.observation_id IN (SELECT id FROM filtered_obs)
)
SELECT jsonb_build_object(
    'observation_count', s.observation_count,
    'total_vehicles', s.total_vehicles,
    'total_pcu', s.total_pcu,
    'average_congestion_index', s.average_congestion_index,
    'average_speed_kmh', s.average_speed_kmh,
    'dataset_start', s.dataset_start,
    'dataset_end', s.dataset_end,
    'highest_traffic_interval', (SELECT to_jsonb(h) FROM highest_interval h),
    'lowest_traffic_interval', (SELECT to_jsonb(l) FROM lowest_interval l),
    'vehicle_category_distribution', COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'code', ct.code,
                    'name', ct.name,
                    'display_order', ct.display_order,
                    'total_vehicles', ct.total_vehicles,
                    'pcu_contribution', ct.pcu_contribution
                )
                ORDER BY ct.display_order ASC
            )
            FROM category_totals ct
        ),
        '[]'::jsonb
    ),
    'turning_movements', (SELECT to_jsonb(m) FROM movement_totals m)
)
FROM summary s;
$$;

-- ----------------------------------------------------------------------------
-- 3. Traffic Trends Time-Series (Excludes Partial Buckets)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_traffic_trends(
    p_start            TIMESTAMPTZ DEFAULT NULL,
    p_end              TIMESTAMPTZ DEFAULT NULL,
    p_junction_id      UUID        DEFAULT NULL,
    p_scenario_id      UUID        DEFAULT NULL,
    p_interval_minutes INTEGER     DEFAULT 60,
    p_limit            INTEGER     DEFAULT 500
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
WITH filtered_obs AS (
    SELECT
        o.id,
        o.junction_id,
        o.interval_start,
        o.interval_end,
        o.interval_minutes,
        o.total_vehicles,
        o.total_pcu,
        o.avg_speed_kmh,
        o.congestion_index,
        date_bin(
            make_interval(mins => p_interval_minutes),
            o.interval_start,
            TIMESTAMPTZ '1970-01-01T00:00:00Z'
        ) AS bucket_start
    FROM public.traffic_observations o
    WHERE o.is_simulated = true
      AND (p_start IS NULL OR o.interval_start >= p_start)
      AND (p_end IS NULL OR o.interval_end <= p_end)
      AND (p_junction_id IS NULL OR o.junction_id = p_junction_id)
      AND (p_scenario_id IS NULL OR o.scenario_id = p_scenario_id)
),
bucket_junction_coverage AS (
    SELECT
        bucket_start,
        junction_id,
        SUM(interval_minutes)::INTEGER AS covered_minutes
    FROM filtered_obs
    GROUP BY bucket_start, junction_id
),
complete_bucket_junctions AS (
    SELECT bucket_start, junction_id
    FROM bucket_junction_coverage
    WHERE covered_minutes = p_interval_minutes
),
complete_obs AS (
    SELECT fo.*
    FROM filtered_obs fo
    JOIN complete_bucket_junctions cbj
      ON cbj.bucket_start = fo.bucket_start
     AND cbj.junction_id = fo.junction_id
),
bucket_obs_stats AS (
    SELECT
        bucket_start,
        bucket_start + make_interval(mins => p_interval_minutes) AS bucket_end,
        COUNT(*)::INTEGER AS observation_count,
        COUNT(DISTINCT junction_id)::INTEGER AS junction_count,
        SUM(total_vehicles)::BIGINT AS total_vehicles,
        SUM(total_pcu)::NUMERIC(14,2) AS total_pcu,
        ROUND(AVG(congestion_index), 4) AS average_congestion_index,
        ROUND(AVG(avg_speed_kmh), 2) AS average_speed_kmh
    FROM complete_obs
    GROUP BY bucket_start
    ORDER BY bucket_start ASC
    LIMIT p_limit
),
bucket_category_totals AS (
    SELECT
        co.bucket_start,
        COALESCE(SUM(CASE WHEN vc.code = 'car' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS car,
        COALESCE(SUM(CASE WHEN vc.code = 'two_wheeler' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS two_wheeler,
        COALESCE(SUM(CASE WHEN vc.code = 'three_wheeler' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS three_wheeler,
        COALESCE(SUM(CASE WHEN vc.code = 'bus' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS bus,
        COALESCE(SUM(CASE WHEN vc.code = 'lcv' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS lcv,
        COALESCE(SUM(CASE WHEN vc.code = 'truck' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS truck,
        COALESCE(SUM(CASE WHEN vc.code = 'bicycle' THEN ovc.vehicle_count ELSE 0 END), 0)::BIGINT AS bicycle
    FROM complete_obs co
    JOIN public.observation_vehicle_counts ovc ON ovc.observation_id = co.id
    JOIN public.vehicle_categories vc ON vc.id = ovc.vehicle_category_id
    WHERE co.bucket_start IN (SELECT bucket_start FROM bucket_obs_stats)
    GROUP BY co.bucket_start
)
SELECT jsonb_build_object(
    'min_stored_interval_minutes', (SELECT MIN(interval_minutes)::INTEGER FROM filtered_obs),
    'partial_buckets_excluded', (
        SELECT COUNT(*)::INTEGER
        FROM bucket_junction_coverage
        WHERE covered_minutes <> p_interval_minutes
    ),
    'buckets', COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'bucket_start', bos.bucket_start,
                    'bucket_end', bos.bucket_end,
                    'interval_minutes', p_interval_minutes,
                    'observation_count', bos.observation_count,
                    'junction_count', bos.junction_count,
                    'total_vehicles', bos.total_vehicles,
                    'total_pcu', bos.total_pcu,
                    'average_congestion_index', bos.average_congestion_index,
                    'average_speed_kmh', bos.average_speed_kmh,
                    'vehicle_category_totals', jsonb_build_object(
                        'car', COALESCE(bct.car, 0),
                        'two_wheeler', COALESCE(bct.two_wheeler, 0),
                        'three_wheeler', COALESCE(bct.three_wheeler, 0),
                        'bus', COALESCE(bct.bus, 0),
                        'lcv', COALESCE(bct.lcv, 0),
                        'truck', COALESCE(bct.truck, 0),
                        'bicycle', COALESCE(bct.bicycle, 0)
                    )
                )
                ORDER BY bos.bucket_start ASC
            )
            FROM bucket_obs_stats bos
            LEFT JOIN bucket_category_totals bct ON bct.bucket_start = bos.bucket_start
        ),
        '[]'::jsonb
    )
);
$$;

-- ----------------------------------------------------------------------------
-- 4. Vehicle Distribution Analytics
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_vehicle_distribution(
    p_start       TIMESTAMPTZ DEFAULT NULL,
    p_end         TIMESTAMPTZ DEFAULT NULL,
    p_junction_id UUID        DEFAULT NULL,
    p_scenario_id UUID        DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
WITH filtered_obs AS (
    SELECT
        o.id,
        o.interval_start,
        o.interval_end,
        o.total_vehicles,
        o.total_pcu
    FROM public.traffic_observations o
    WHERE o.is_simulated = true
      AND (p_start IS NULL OR o.interval_start >= p_start)
      AND (p_end IS NULL OR o.interval_end <= p_end)
      AND (p_junction_id IS NULL OR o.junction_id = p_junction_id)
      AND (p_scenario_id IS NULL OR o.scenario_id = p_scenario_id)
),
summary AS (
    SELECT
        COUNT(*)::INTEGER AS observation_count,
        COALESCE(SUM(total_vehicles), 0)::BIGINT AS total_vehicles,
        COALESCE(SUM(total_pcu), 0)::NUMERIC(14,2) AS total_pcu,
        MIN(interval_start) AS dataset_start,
        MAX(interval_end) AS dataset_end
    FROM filtered_obs
),
category_totals AS (
    SELECT
        vc.code,
        vc.name,
        vc.display_order,
        COALESCE(SUM(ovc.vehicle_count), 0)::BIGINT AS total_vehicles,
        COALESCE(SUM(ovc.pcu_equivalent), 0)::NUMERIC(14,2) AS pcu_contribution
    FROM public.vehicle_categories vc
    LEFT JOIN public.observation_vehicle_counts ovc
        ON ovc.vehicle_category_id = vc.id
       AND ovc.observation_id IN (SELECT id FROM filtered_obs)
    GROUP BY vc.code, vc.name, vc.display_order
    ORDER BY vc.display_order ASC
)
SELECT jsonb_build_object(
    'observation_count', s.observation_count,
    'total_vehicles', s.total_vehicles,
    'total_pcu', s.total_pcu,
    'dataset_start', s.dataset_start,
    'dataset_end', s.dataset_end,
    'categories', COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'code', ct.code,
                    'name', ct.name,
                    'display_order', ct.display_order,
                    'total_vehicles', ct.total_vehicles,
                    'pcu_contribution', ct.pcu_contribution
                )
                ORDER BY ct.display_order ASC
            )
            FROM category_totals ct
        ),
        '[]'::jsonb
    )
)
FROM summary s;
$$;

-- ----------------------------------------------------------------------------
-- 5. Congestion Analytics
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_congestion(
    p_start            TIMESTAMPTZ DEFAULT NULL,
    p_end              TIMESTAMPTZ DEFAULT NULL,
    p_junction_id      UUID        DEFAULT NULL,
    p_scenario_id      UUID        DEFAULT NULL,
    p_interval_minutes INTEGER     DEFAULT 60
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
WITH filtered_obs AS (
    SELECT
        o.id,
        o.junction_id,
        o.interval_start,
        o.interval_end,
        o.interval_minutes,
        o.congestion_index,
        o.congestion_level,
        date_bin(
            make_interval(mins => p_interval_minutes),
            o.interval_start,
            TIMESTAMPTZ '1970-01-01T00:00:00Z'
        ) AS bucket_start
    FROM public.traffic_observations o
    WHERE o.is_simulated = true
      AND (p_start IS NULL OR o.interval_start >= p_start)
      AND (p_end IS NULL OR o.interval_end <= p_end)
      AND (p_junction_id IS NULL OR o.junction_id = p_junction_id)
      AND (p_scenario_id IS NULL OR o.scenario_id = p_scenario_id)
),
overall AS (
    SELECT
        COUNT(*)::INTEGER AS observation_count,
        ROUND(AVG(congestion_index), 4) AS average_congestion_index,
        MAX(congestion_index) AS max_congestion_index,
        MIN(interval_start) AS dataset_start,
        MAX(interval_end) AS dataset_end,
        COUNT(*) FILTER (WHERE congestion_level = 'low')::INTEGER AS low_count,
        COUNT(*) FILTER (WHERE congestion_level = 'moderate')::INTEGER AS moderate_count,
        COUNT(*) FILTER (WHERE congestion_level = 'high')::INTEGER AS high_count,
        COUNT(*) FILTER (WHERE congestion_level = 'severe')::INTEGER AS severe_count
    FROM filtered_obs
),
junction_summary AS (
    SELECT
        j.id AS junction_id,
        j.code AS junction_code,
        j.name AS junction_name,
        j.corridor,
        COUNT(*)::INTEGER AS observation_count,
        ROUND(AVG(o.congestion_index), 4) AS average_congestion_index,
        MAX(o.congestion_index) AS max_congestion_index,
        COUNT(*) FILTER (WHERE o.congestion_level = 'low')::INTEGER AS low_count,
        COUNT(*) FILTER (WHERE o.congestion_level = 'moderate')::INTEGER AS moderate_count,
        COUNT(*) FILTER (WHERE o.congestion_level = 'high')::INTEGER AS high_count,
        COUNT(*) FILTER (WHERE o.congestion_level = 'severe')::INTEGER AS severe_count
    FROM filtered_obs o
    JOIN public.junctions j ON j.id = o.junction_id
    GROUP BY j.id, j.code, j.name, j.corridor
    ORDER BY AVG(o.congestion_index) DESC, MAX(o.congestion_index) DESC, j.code ASC
),
complete_bucket_junctions AS (
    SELECT bucket_start, junction_id
    FROM filtered_obs
    GROUP BY bucket_start, junction_id
    HAVING SUM(interval_minutes) = p_interval_minutes
),
complete_obs AS (
    SELECT fo.*
    FROM filtered_obs fo
    JOIN complete_bucket_junctions cbj
      ON cbj.bucket_start = fo.bucket_start
     AND cbj.junction_id = fo.junction_id
),
bucket_series AS (
    SELECT
        bucket_start,
        bucket_start + make_interval(mins => p_interval_minutes) AS bucket_end,
        COUNT(*)::INTEGER AS observation_count,
        ROUND(AVG(congestion_index), 4) AS average_congestion_index,
        MAX(congestion_index) AS max_congestion_index
    FROM complete_obs
    GROUP BY bucket_start
    ORDER BY bucket_start ASC
    LIMIT 500
)
SELECT jsonb_build_object(
    'observation_count', ov.observation_count,
    'average_congestion_index', ov.average_congestion_index,
    'max_congestion_index', ov.max_congestion_index,
    'dataset_start', ov.dataset_start,
    'dataset_end', ov.dataset_end,
    'level_distribution', jsonb_build_object(
        'low', ov.low_count,
        'moderate', ov.moderate_count,
        'high', ov.high_count,
        'severe', ov.severe_count
    ),
    'most_congested_junction', (SELECT to_jsonb(js) FROM junction_summary js LIMIT 1),
    'junction_summaries', COALESCE(
        (SELECT jsonb_agg(to_jsonb(js)) FROM junction_summary js),
        '[]'::jsonb
    ),
    'time_series', COALESCE(
        (SELECT jsonb_agg(to_jsonb(bs) ORDER BY bs.bucket_start ASC) FROM bucket_series bs),
        '[]'::jsonb
    )
)
FROM overall ov;
$$;

-- ----------------------------------------------------------------------------
-- 6. Turning Movement Analytics
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_analytics_turning_movements(
    p_start       TIMESTAMPTZ DEFAULT NULL,
    p_end         TIMESTAMPTZ DEFAULT NULL,
    p_junction_id UUID        DEFAULT NULL,
    p_scenario_id UUID        DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
WITH filtered_obs AS (
    SELECT
        o.id,
        o.junction_id,
        o.interval_start,
        o.interval_end
    FROM public.traffic_observations o
    WHERE o.is_simulated = true
      AND (p_start IS NULL OR o.interval_start >= p_start)
      AND (p_end IS NULL OR o.interval_end <= p_end)
      AND (p_junction_id IS NULL OR o.junction_id = p_junction_id)
      AND (p_scenario_id IS NULL OR o.scenario_id = p_scenario_id)
),
summary AS (
    SELECT
        (SELECT COUNT(*)::INTEGER FROM filtered_obs) AS observation_count,
        (SELECT MIN(interval_start) FROM filtered_obs) AS dataset_start,
        (SELECT MAX(interval_end) FROM filtered_obs) AS dataset_end,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'left' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS left_count,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'right' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS right_count,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'straight' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS straight_count,
        COALESCE(SUM(tm.vehicle_count), 0)::BIGINT AS total_movements
    FROM public.turning_movements tm
    WHERE tm.observation_id IN (SELECT id FROM filtered_obs)
),
by_junction AS (
    SELECT
        j.id AS junction_id,
        j.code AS junction_code,
        j.name AS junction_name,
        j.corridor,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'left' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS left_count,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'right' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS right_count,
        COALESCE(SUM(CASE WHEN tm.movement_type = 'straight' THEN tm.vehicle_count ELSE 0 END), 0)::BIGINT AS straight_count,
        COALESCE(SUM(tm.vehicle_count), 0)::BIGINT AS total_movements
    FROM filtered_obs o
    JOIN public.junctions j ON j.id = o.junction_id
    JOIN public.turning_movements tm ON tm.observation_id = o.id
    GROUP BY j.id, j.code, j.name, j.corridor
    ORDER BY total_movements DESC, j.code ASC
)
SELECT jsonb_build_object(
    'observation_count', s.observation_count,
    'dataset_start', s.dataset_start,
    'dataset_end', s.dataset_end,
    'left_count', s.left_count,
    'right_count', s.right_count,
    'straight_count', s.straight_count,
    'total_movements', s.total_movements,
    'by_junction', COALESCE(
        (SELECT jsonb_agg(to_jsonb(bj)) FROM by_junction bj),
        '[]'::jsonb
    )
)
FROM summary s;
$$;

-- Restrict RPC execution strictly to service_role (backend server-side only)
REVOKE ALL ON FUNCTION public.get_analytics_overview(TIMESTAMPTZ, TIMESTAMPTZ, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_analytics_junction_detail(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_analytics_traffic_trends(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_analytics_vehicle_distribution(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_analytics_congestion(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_analytics_turning_movements(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_analytics_overview(TIMESTAMPTZ, TIMESTAMPTZ, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_analytics_junction_detail(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_analytics_traffic_trends(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_analytics_vehicle_distribution(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_analytics_congestion(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_analytics_turning_movements(TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID) TO service_role;
