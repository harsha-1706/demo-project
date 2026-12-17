-- ============================================================================
-- TrafficPulse | Reference Seed Data: Vehicle Categories
-- File: supabase/seed.sql
--
-- Purpose:
--   Seeds the seven canonical TrafficPulse vehicle categories and their PCU
--   (Passenger Car Unit) equivalency weights.
--
-- Safety & Idempotency:
--   - Uses ON CONFLICT (code) DO UPDATE so it can be rerun safely without
--     creating duplicate records.
--   - Contains ONLY static lookup categories; does NOT insert any traffic
--     observations, junctions, or simulation records.
-- ============================================================================

INSERT INTO public.vehicle_categories (code, name, pcu_factor, display_order, description)
VALUES
    ('car',           'Cars',                              1.00, 1, 'Passenger cars, hatchbacks, sedans, and SUVs'),
    ('two_wheeler',   'Two-wheelers',                      0.50, 2, 'Motorcycles and scooters'),
    ('three_wheeler', 'Three-wheelers',                    0.80, 3, 'Auto-rickshaws and passenger three-wheelers'),
    ('bus',           'Buses',                             3.00, 4, 'Public transit and private passenger buses'),
    ('lcv',           'Light Commercial Vehicles (LCVs)',  1.50, 5, 'Small delivery vans, tempos, and mini-trucks'),
    ('truck',         'Trucks',                            3.00, 6, 'Heavy commercial goods vehicles and multi-axle trucks'),
    ('bicycle',       'Bicycles',                          0.25, 7, 'Non-motorized pedal cycles and e-bicycles')
ON CONFLICT (code) DO UPDATE
SET
    name          = EXCLUDED.name,
    pcu_factor    = EXCLUDED.pcu_factor,
    display_order = EXCLUDED.display_order,
    description   = EXCLUDED.description;
