-- ============================================================================
-- TrafficPulse | Phase 4.6: Atomic Forecast Batch Insert RPC
-- Migration: 20261217000400_forecast_atomic_rpc.sql
--
-- Purpose:
--   Atomically inserts a batch of aggregate and vehicle-category-level
--   short-term traffic forecast rows into public.traffic_forecasts inside a
--   single PostgreSQL transaction.
--
-- Security:
--   - SECURITY INVOKER with fixed search_path = public.
--   - Execute permission revoked from PUBLIC, anon, and authenticated roles
--     and granted exclusively to service_role.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.insert_forecasts_batch(p_forecasts JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_item           JSONB;
    v_inserted_count INTEGER := 0;
BEGIN
    IF p_forecasts IS NULL
       OR jsonb_typeof(p_forecasts) <> 'array'
       OR jsonb_array_length(p_forecasts) = 0 THEN
        RAISE EXCEPTION 'p_forecasts must be a non-empty JSON array'
            USING ERRCODE = '22023';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_forecasts)
    LOOP
        INSERT INTO public.traffic_forecasts (
            junction_id,
            scenario_id,
            vehicle_category_id,
            target_interval_start,
            target_interval_end,
            horizon_minutes,
            predicted_vehicle_count,
            predicted_pcu,
            predicted_congestion_index,
            predicted_congestion_level,
            confidence_lower,
            confidence_upper,
            confidence_score,
            model_name,
            model_version,
            forecast_generated_at,
            is_predicted,
            is_simulated_basis
        )
        VALUES (
            (v_item->>'junction_id')::UUID,
            NULLIF(v_item->>'scenario_id', '')::UUID,
            NULLIF(v_item->>'vehicle_category_id', '')::UUID,
            (v_item->>'target_interval_start')::TIMESTAMPTZ,
            (v_item->>'target_interval_end')::TIMESTAMPTZ,
            (v_item->>'horizon_minutes')::SMALLINT,
            (v_item->>'predicted_vehicle_count')::INTEGER,
            NULLIF(v_item->>'predicted_pcu', '')::NUMERIC(10,2),
            (v_item->>'predicted_congestion_index')::NUMERIC(5,4),
            v_item->>'predicted_congestion_level',
            NULLIF(v_item->>'confidence_lower', '')::INTEGER,
            NULLIF(v_item->>'confidence_upper', '')::INTEGER,
            NULLIF(v_item->>'confidence_score', '')::NUMERIC(4,3),
            v_item->>'model_name',
            v_item->>'model_version',
            (v_item->>'forecast_generated_at')::TIMESTAMPTZ,
            true,
            true
        );

        v_inserted_count := v_inserted_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'inserted_forecasts', v_inserted_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.insert_forecasts_batch(JSONB)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.insert_forecasts_batch(JSONB)
    TO service_role;
