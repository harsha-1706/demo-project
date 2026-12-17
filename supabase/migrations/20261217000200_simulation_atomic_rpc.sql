-- ============================================================================
-- TrafficPulse | Phase 4.4: Atomic Simulation Observation Batch Insert RPC
-- Migration: 20261217000200_simulation_atomic_rpc.sql
--
-- Purpose:
--   Provides an atomic PostgreSQL transaction boundary when inserting
--   generated simulated observations along with their child
--   observation_vehicle_counts and turning_movements records.
--
-- Security:
--   - SECURITY INVOKER with fixed search_path = public.
--   - Execute permission revoked from PUBLIC, anon, and authenticated roles
--     and granted exclusively to service_role (Express backend).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.insert_simulated_observations_batch(p_observations JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_item               JSONB;
    v_vc                 JSONB;
    v_tm                 JSONB;
    v_obs_id             UUID;
    v_obs_count          INTEGER := 0;
    v_vc_count           INTEGER := 0;
    v_tm_count           INTEGER := 0;
BEGIN
    IF p_observations IS NULL
       OR jsonb_typeof(p_observations) <> 'array'
       OR jsonb_array_length(p_observations) = 0 THEN
        RAISE EXCEPTION 'p_observations must be a non-empty JSON array'
            USING ERRCODE = '22023';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_observations)
    LOOP
        IF v_item->'vehicle_counts' IS NULL
           OR jsonb_typeof(v_item->'vehicle_counts') <> 'array'
           OR jsonb_array_length(v_item->'vehicle_counts') = 0 THEN
            RAISE EXCEPTION 'Each observation must include a non-empty vehicle_counts array'
                USING ERRCODE = '22023';
        END IF;

        IF v_item->'turning_movements' IS NULL
           OR jsonb_typeof(v_item->'turning_movements') <> 'array'
           OR jsonb_array_length(v_item->'turning_movements') = 0 THEN
            RAISE EXCEPTION 'Each observation must include a non-empty turning_movements array'
                USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.traffic_observations (
            junction_id,
            scenario_id,
            data_source,
            is_simulated,
            interval_start,
            interval_end,
            interval_minutes,
            total_vehicles,
            total_pcu,
            avg_speed_kmh,
            congestion_index,
            congestion_level
        )
        VALUES (
            (v_item->>'junction_id')::UUID,
            (v_item->>'scenario_id')::UUID,
            'simulated',
            true,
            (v_item->>'interval_start')::TIMESTAMPTZ,
            (v_item->>'interval_end')::TIMESTAMPTZ,
            (v_item->>'interval_minutes')::SMALLINT,
            (v_item->>'total_vehicles')::INTEGER,
            (v_item->>'total_pcu')::NUMERIC(10,2),
            NULLIF(v_item->>'avg_speed_kmh', '')::NUMERIC(5,2),
            (v_item->>'congestion_index')::NUMERIC(5,4),
            v_item->>'congestion_level'
        )
        RETURNING id INTO v_obs_id;

        v_obs_count := v_obs_count + 1;

        FOR v_vc IN SELECT value FROM jsonb_array_elements(v_item->'vehicle_counts')
        LOOP
            INSERT INTO public.observation_vehicle_counts (
                observation_id,
                vehicle_category_id,
                vehicle_count,
                pcu_equivalent
            )
            VALUES (
                v_obs_id,
                (v_vc->>'vehicle_category_id')::UUID,
                (v_vc->>'vehicle_count')::INTEGER,
                (v_vc->>'pcu_equivalent')::NUMERIC(10,2)
            );
            v_vc_count := v_vc_count + 1;
        END LOOP;

        FOR v_tm IN SELECT value FROM jsonb_array_elements(v_item->'turning_movements')
        LOOP
            INSERT INTO public.turning_movements (
                observation_id,
                movement_type,
                vehicle_count
            )
            VALUES (
                v_obs_id,
                v_tm->>'movement_type',
                (v_tm->>'vehicle_count')::INTEGER
            );
            v_tm_count := v_tm_count + 1;
        END LOOP;
    END LOOP;

    RETURN jsonb_build_object(
        'inserted_observations', v_obs_count,
        'inserted_vehicle_counts', v_vc_count,
        'inserted_turning_movements', v_tm_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.insert_simulated_observations_batch(JSONB)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.insert_simulated_observations_batch(JSONB)
    TO service_role;
