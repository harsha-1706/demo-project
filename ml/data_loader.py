"""Dataset loader for TrafficPulse AI Traffic Predictor.

Loads historical synthetic traffic observations either from:
1. Supabase PostgreSQL REST API (when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
   are provided in environment variables or backend/.env), or
2. A deterministic local replica of TrafficPulse's seeded synthetic simulation
   generator (backend/src/simulation/traffic-generator.js), which produces the
   exact 24-hour, 10-junction, 960-observation demo dataset when credentials
   are absent.

All traffic observations are synthetic demo data (is_simulated = True).
"""

from __future__ import annotations

import json
import math
import os
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

IST_OFFSET = timedelta(hours=5, minutes=30)

VEHICLE_CATEGORIES = [
    {"code": "car", "name": "Cars", "pcu_factor": 1.00, "display_order": 1},
    {"code": "two_wheeler", "name": "Two-wheelers", "pcu_factor": 0.50, "display_order": 2},
    {"code": "three_wheeler", "name": "Three-wheelers", "pcu_factor": 0.80, "display_order": 3},
    {"code": "bus", "name": "Buses", "pcu_factor": 3.00, "display_order": 4},
    {"code": "lcv", "name": "Light Commercial Vehicles (LCVs)", "pcu_factor": 1.50, "display_order": 5},
    {"code": "truck", "name": "Trucks", "pcu_factor": 3.00, "display_order": 6},
    {"code": "bicycle", "name": "Bicycles", "pcu_factor": 0.25, "display_order": 7},
]

DEMO_JUNCTIONS = [
    {
        "code": "TP-ORR-01",
        "name": "Silk Board Demo Interchange",
        "corridor": "South Ring Arterial (Demo)",
        "junction_type": "flyover_interchange",
        "lane_count": 8,
        "hourly_capacity_pcu": 4500,
        "demand_profile": "major_commuter_hub",
    },
    {
        "code": "TP-ORR-02",
        "name": "Marathahalli Demo Cross",
        "corridor": "East Tech Corridor (Demo)",
        "junction_type": "signalized_4way",
        "lane_count": 6,
        "hourly_capacity_pcu": 3400,
        "demand_profile": "tech_corridor_peak",
    },
    {
        "code": "TP-ORR-03",
        "name": "KR Puram Demo Gateway",
        "corridor": "East Tech Corridor (Demo)",
        "junction_type": "flyover_interchange",
        "lane_count": 6,
        "hourly_capacity_pcu": 3600,
        "demand_profile": "freight_mixed_arterial",
    },
    {
        "code": "TP-ORR-04",
        "name": "Whitefield ITPL Demo Node",
        "corridor": "East Tech Corridor (Demo)",
        "junction_type": "signalized_4way",
        "lane_count": 4,
        "hourly_capacity_pcu": 2400,
        "demand_profile": "tech_corridor_peak",
    },
    {
        "code": "TP-NTH-01",
        "name": "Hebbal North Demo Flyover",
        "corridor": "North Airport Express (Demo)",
        "junction_type": "flyover_interchange",
        "lane_count": 8,
        "hourly_capacity_pcu": 4200,
        "demand_profile": "major_commuter_hub",
    },
    {
        "code": "TP-NTH-02",
        "name": "Mekhri Demo Circle",
        "corridor": "North Airport Express (Demo)",
        "junction_type": "roundabout",
        "lane_count": 4,
        "hourly_capacity_pcu": 2600,
        "demand_profile": "urban_commercial",
    },
    {
        "code": "TP-CBD-01",
        "name": "Majestic Transit Demo Hub",
        "corridor": "Central Transit Loop (Demo)",
        "junction_type": "signalized_4way",
        "lane_count": 6,
        "hourly_capacity_pcu": 3000,
        "demand_profile": "transit_commercial_heavy",
    },
    {
        "code": "TP-CBD-02",
        "name": "MG Road Demo Junction",
        "corridor": "Central Transit Loop (Demo)",
        "junction_type": "signalized_3way",
        "lane_count": 4,
        "hourly_capacity_pcu": 2200,
        "demand_profile": "urban_commercial",
    },
    {
        "code": "TP-STH-01",
        "name": "Jayanagar 4th Block Demo",
        "corridor": "South Residential Grid (Demo)",
        "junction_type": "signalized_4way",
        "lane_count": 4,
        "hourly_capacity_pcu": 2000,
        "demand_profile": "neighborhood_mixed",
    },
    {
        "code": "TP-WST-01",
        "name": "Peenya Industrial Demo Gate",
        "corridor": "West Logistics Corridor (Demo)",
        "junction_type": "signalized_3way",
        "lane_count": 4,
        "hourly_capacity_pcu": 2500,
        "demand_profile": "freight_mixed_arterial",
    },
]

PROFILE_CATEGORY_WEIGHTS = {
    "major_commuter_hub": {
        "car": 0.34,
        "two_wheeler": 0.38,
        "three_wheeler": 0.13,
        "bus": 0.06,
        "lcv": 0.04,
        "truck": 0.03,
        "bicycle": 0.02,
    },
    "tech_corridor_peak": {
        "car": 0.37,
        "two_wheeler": 0.39,
        "three_wheeler": 0.11,
        "bus": 0.05,
        "lcv": 0.04,
        "truck": 0.02,
        "bicycle": 0.02,
    },
    "freight_mixed_arterial": {
        "car": 0.22,
        "two_wheeler": 0.30,
        "three_wheeler": 0.10,
        "bus": 0.06,
        "lcv": 0.14,
        "truck": 0.16,
        "bicycle": 0.02,
    },
    "urban_commercial": {
        "car": 0.29,
        "two_wheeler": 0.37,
        "three_wheeler": 0.18,
        "bus": 0.07,
        "lcv": 0.05,
        "truck": 0.02,
        "bicycle": 0.02,
    },
    "transit_commercial_heavy": {
        "car": 0.20,
        "two_wheeler": 0.33,
        "three_wheeler": 0.23,
        "bus": 0.12,
        "lcv": 0.07,
        "truck": 0.03,
        "bicycle": 0.02,
    },
    "neighborhood_mixed": {
        "car": 0.24,
        "two_wheeler": 0.44,
        "three_wheeler": 0.18,
        "bus": 0.04,
        "lcv": 0.04,
        "truck": 0.01,
        "bicycle": 0.05,
    },
}

TURNING_SHARES_BY_TYPE = {
    "flyover_interchange": {"straight": 0.60, "left": 0.22, "right": 0.18},
    "signalized_4way": {"straight": 0.52, "left": 0.25, "right": 0.23},
    "signalized_3way": {"straight": 0.46, "left": 0.28, "right": 0.26},
    "roundabout": {"straight": 0.44, "left": 0.30, "right": 0.26},
    "other": {"straight": 0.50, "left": 0.25, "right": 0.25},
}


def _imul32(a: int, b: int) -> int:
    """Emulate JavaScript Math.imul with 32-bit signed wrap."""
    res = ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF
    return res - 0x100000000 if res & 0x80000000 else res


def _to_int32(val: int) -> int:
    val &= 0xFFFFFFFF
    return val - 0x100000000 if val & 0x80000000 else val


def _create_deterministic_rng(seed_text: str):
    """Exact Python port of createDeterministicRng (FNV-1a + Mulberry32)."""
    h = 2166136261
    for ch in seed_text:
        h ^= ord(ch)
        h = _imul32(h, 16777619)
    state = h & 0xFFFFFFFF

    def next_random() -> float:
        nonlocal state
        state = _to_int32(state + 0x6D2B79F5)
        s_u = state & 0xFFFFFFFF
        t = _imul32(state ^ (s_u >> 15), 1 | state)
        t_u = t & 0xFFFFFFFF
        t = (t + _imul32(t ^ (t_u >> 7), 61 | t)) ^ t
        t = _to_int32(t)
        t_u = t & 0xFFFFFFFF
        return ((t ^ (t_u >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return next_random


def _js_round(value: float) -> int:
    return int(math.floor(value + 0.5))


def _allocate_integer_counts(total_count: int, weights_by_key: dict[str, float]) -> dict[str, int]:
    keys = list(weights_by_key.keys())
    if not keys:
        return {}
    if total_count <= 0:
        return {k: 0 for k in keys}
    weight_sum = sum(max(0.0, weights_by_key.get(k, 0.0)) for k in keys)
    if weight_sum <= 0:
        return {k: (total_count if idx == 0 else 0) for idx, k in enumerate(keys)}

    floors: dict[str, int] = {}
    remainders: list[tuple[str, float]] = []
    allocated = 0
    for key in keys:
        exact = (max(0.0, weights_by_key.get(key, 0.0)) / weight_sum) * total_count
        floored = math.floor(exact)
        floors[key] = floored
        allocated += floored
        remainders.append((key, exact - floored))

    remainders.sort(key=lambda item: item[1], reverse=True)
    remaining = total_count - allocated
    for key, _ in remainders[:remaining]:
        floors[key] += 1
    return floors


def _get_diurnal_demand_factor(ist_hour: int, ist_minute: int, profile_key: str) -> float:
    hour_decimal = ist_hour + ist_minute / 60.0
    if hour_decimal < 5.5:
        base_factor = 0.16
    elif hour_decimal < 7.5:
        base_factor = 0.16 + ((hour_decimal - 5.5) / 2.0) * 0.44
    elif hour_decimal < 10.75:
        peak_progress = (hour_decimal - 7.5) / 3.25
        base_factor = 0.6 + math.sin(peak_progress * math.pi) * 0.42
    elif hour_decimal < 16.25:
        base_factor = 0.5 + math.sin(((hour_decimal - 10.75) / 5.5) * math.pi) * 0.08
    elif hour_decimal < 21.0:
        evening_progress = (hour_decimal - 16.25) / 4.75
        base_factor = 0.54 + math.sin(evening_progress * math.pi) * 0.52
    elif hour_decimal < 22.5:
        base_factor = 0.54 - ((hour_decimal - 21.0) / 1.5) * 0.28
    else:
        base_factor = 0.2

    if profile_key == "freight_mixed_arterial" and (hour_decimal >= 22 or hour_decimal < 6):
        base_factor += 0.16
    elif profile_key == "tech_corridor_peak" and 8.5 <= hour_decimal <= 20.5:
        base_factor *= 1.06
    elif profile_key == "neighborhood_mixed":
        base_factor *= 0.85

    return max(0.1, base_factor)


def _get_category_weights_for_hour(profile_key: str, ist_hour: int) -> dict[str, float]:
    base = dict(PROFILE_CATEGORY_WEIGHTS.get(profile_key, PROFILE_CATEGORY_WEIGHTS["neighborhood_mixed"]))
    if ist_hour >= 22 or ist_hour < 6:
        base["bicycle"] = max(0.005, base["bicycle"] * 0.35)
        base["truck"] = base["truck"] * 1.45
        base["lcv"] = base["lcv"] * 1.25
    total = sum(base.values())
    return {k: v / total for k, v in base.items()}


def _classify_congestion_level(congestion_index: float) -> str:
    if congestion_index < 0.5:
        return "low"
    if congestion_index < 0.8:
        return "moderate"
    if congestion_index < 1.0:
        return "high"
    return "severe"


def _estimate_avg_speed_kmh(congestion_index: float, junction_type: str) -> float:
    free_flow = 52.0 if junction_type == "flyover_interchange" else 42.0
    min_speed = 9.0
    clamped_ratio = min(1.35, max(0.0, congestion_index))
    raw_speed = free_flow - clamped_ratio * (free_flow - min_speed) * 0.82
    return round(max(min_speed, min(free_flow, raw_speed)), 2)


def generate_synthetic_dataset(
    start_iso: str = "2026-12-17T00:00:00.000Z",
    interval_count: int = 96,
    interval_minutes: int = 15,
    seed: int = 20261217,
    scenario_code: str = "tp-sim-weekday-typical-v1",
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Generates the exact deterministic 24-hour TrafficPulse synthetic dataset."""
    start_dt = datetime.fromisoformat(start_iso.replace("Z", "+00:00")).astimezone(timezone.utc)
    records: list[dict[str, Any]] = []

    for junction in DEMO_JUNCTIONS:
        interval_cap_pcu = junction["hourly_capacity_pcu"] * (interval_minutes / 60.0)
        profile_key = junction["demand_profile"]
        j_type = junction["junction_type"]

        for step in range(interval_count):
            interval_start = start_dt + timedelta(minutes=step * interval_minutes)
            interval_end = interval_start + timedelta(minutes=interval_minutes)
            start_str = interval_start.strftime("%Y-%m-%dT%H:%M:%S.000Z")
            end_str = interval_end.strftime("%Y-%m-%dT%H:%M:%S.000Z")

            rng = _create_deterministic_rng(
                f"{seed}:{scenario_code}:{junction['code']}:{start_str}"
            )
            ist_dt = interval_start + IST_OFFSET
            diurnal_factor = _get_diurnal_demand_factor(ist_dt.hour, ist_dt.minute, profile_key)
            jitter = 0.92 + rng() * 0.16
            target_pcu = max(5.0, interval_cap_pcu * diurnal_factor * jitter)

            cat_weights = _get_category_weights_for_hour(profile_key, ist_dt.hour)
            weighted_avg_pcu = sum(
                cat_weights.get(cat["code"], 0.05) * cat["pcu_factor"] for cat in VEHICLE_CATEGORIES
            )
            total_vehicles = max(1, _js_round(target_pcu / max(0.25, weighted_avg_pcu)))
            allocated = _allocate_integer_counts(total_vehicles, cat_weights)

            computed_total_vehicles = sum(allocated[cat["code"]] for cat in VEHICLE_CATEGORIES)
            computed_total_pcu = round(
                sum(round(allocated[cat["code"]] * cat["pcu_factor"], 2) for cat in VEHICLE_CATEGORIES),
                2,
            )
            congestion_index = round(min(9.9999, computed_total_pcu / interval_cap_pcu), 4)
            congestion_level = _classify_congestion_level(congestion_index)
            avg_speed = _estimate_avg_speed_kmh(congestion_index, j_type)

            base_shares = TURNING_SHARES_BY_TYPE.get(j_type, TURNING_SHARES_BY_TYPE["other"])
            jitter_left = (rng() - 0.5) * 0.04
            jitter_right = (rng() - 0.5) * 0.04
            turn_weights = {
                "left": max(0.1, base_shares["left"] + jitter_left),
                "right": max(0.1, base_shares["right"] + jitter_right),
                "straight": max(0.25, base_shares["straight"] - jitter_left - jitter_right),
            }
            turning = _allocate_integer_counts(computed_total_vehicles, turn_weights)

            records.append(
                {
                    "junction_code": junction["code"],
                    "junction_name": junction["name"],
                    "junction_type": j_type,
                    "lane_count": junction["lane_count"],
                    "hourly_capacity_pcu": junction["hourly_capacity_pcu"],
                    "interval_start": start_str,
                    "interval_end": end_str,
                    "interval_minutes": interval_minutes,
                    "total_vehicles": computed_total_vehicles,
                    "total_pcu": computed_total_pcu,
                    "avg_speed_kmh": avg_speed,
                    "congestion_index": congestion_index,
                    "congestion_level": congestion_level,
                    "cat_car": allocated["car"],
                    "cat_two_wheeler": allocated["two_wheeler"],
                    "cat_three_wheeler": allocated["three_wheeler"],
                    "cat_bus": allocated["bus"],
                    "cat_lcv": allocated["lcv"],
                    "cat_truck": allocated["truck"],
                    "cat_bicycle": allocated["bicycle"],
                    "turn_left": turning["left"],
                    "turn_right": turning["right"],
                    "turn_straight": turning["straight"],
                    "is_simulated": True,
                    "data_source": "simulated",
                }
            )

    summary = {
        "source": "deterministic_synthetic_generator_replica",
        "is_simulated": True,
        "junction_count": len(DEMO_JUNCTIONS),
        "observation_count": len(records),
        "vehicle_count_records": len(records) * len(VEHICLE_CATEGORIES),
        "turning_movement_records": len(records) * 3,
        "total_vehicles": sum(r["total_vehicles"] for r in records),
        "total_pcu": round(sum(r["total_pcu"] for r in records), 2),
        "window_start": start_iso,
        "interval_count_per_junction": interval_count,
        "interval_minutes": interval_minutes,
    }
    return records, summary


def _read_backend_dotenv(repo_root: Path) -> dict[str, str]:
    env_path = repo_root / "backend" / ".env"
    values: dict[str, str] = {}
    if not env_path.exists():
        return values
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


def _supabase_get(base_url: str, service_key: str, path_and_query: str) -> list[dict[str, Any]]:
    url = f"{base_url.rstrip('/')}/rest/v1/{path_and_query.lstrip('/')}"
    req = urllib.request.Request(
        url,
        headers={
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Accept": "application/json",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_observations_from_supabase(repo_root: Path) -> tuple[list[dict[str, Any]], dict[str, Any]] | None:
    """Fetches observations from Supabase if credentials are configured locally."""
    dotenv_vals = _read_backend_dotenv(repo_root)
    supabase_url = os.environ.get("SUPABASE_URL") or dotenv_vals.get("SUPABASE_URL", "")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or dotenv_vals.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not supabase_url or not service_key:
        return None

    junctions = _supabase_get(supabase_url, service_key, "junctions?is_active=eq.true&select=*")
    categories = _supabase_get(supabase_url, service_key, "vehicle_categories?select=*")
    cat_by_id = {c["id"]: c["code"] for c in categories}
    junc_by_id = {j["id"]: j for j in junctions}

    obs_rows: list[dict[str, Any]] = []
    offset = 0
    page_size = 500
    while True:
        query = (
            "traffic_observations?"
            "is_simulated=eq.true"
            "&select=id,junction_id,interval_start,interval_end,interval_minutes,total_vehicles,total_pcu,avg_speed_kmh,congestion_index,congestion_level,"
            "observation_vehicle_counts(vehicle_category_id,vehicle_count),"
            "turning_movements(movement_type,vehicle_count)"
            f"&order=interval_start.asc&limit={page_size}&offset={offset}"
        )
        batch = _supabase_get(supabase_url, service_key, query)
        if not batch:
            break
        obs_rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size

    if not obs_rows:
        return None

    records: list[dict[str, Any]] = []
    for obs in obs_rows:
        j = junc_by_id.get(obs["junction_id"])
        if not j:
            continue
        cat_counts = {c["code"]: 0 for c in VEHICLE_CATEGORIES}
        for ovc in obs.get("observation_vehicle_counts") or []:
            code = cat_by_id.get(ovc["vehicle_category_id"])
            if code:
                cat_counts[code] = int(ovc["vehicle_count"])
        turns = {"left": 0, "right": 0, "straight": 0}
        for tm in obs.get("turning_movements") or []:
            mtype = tm.get("movement_type")
            if mtype in turns:
                turns[mtype] = int(tm["vehicle_count"])
        records.append(
            {
                "junction_code": j["code"],
                "junction_name": j["name"],
                "junction_type": j["junction_type"],
                "lane_count": int(j["lane_count"]),
                "hourly_capacity_pcu": int(j["hourly_capacity_pcu"]),
                "interval_start": obs["interval_start"],
                "interval_end": obs["interval_end"],
                "interval_minutes": int(obs["interval_minutes"]),
                "total_vehicles": int(obs["total_vehicles"]),
                "total_pcu": float(obs["total_pcu"]),
                "avg_speed_kmh": float(obs["avg_speed_kmh"]) if obs.get("avg_speed_kmh") is not None else 0.0,
                "congestion_index": float(obs["congestion_index"]),
                "congestion_level": obs["congestion_level"],
                "cat_car": cat_counts["car"],
                "cat_two_wheeler": cat_counts["two_wheeler"],
                "cat_three_wheeler": cat_counts["three_wheeler"],
                "cat_bus": cat_counts["bus"],
                "cat_lcv": cat_counts["lcv"],
                "cat_truck": cat_counts["truck"],
                "cat_bicycle": cat_counts["bicycle"],
                "turn_left": turns["left"],
                "turn_right": turns["right"],
                "turn_straight": turns["straight"],
                "is_simulated": True,
                "data_source": "simulated",
            }
        )

    summary = {
        "source": "supabase_live_rest_api",
        "is_simulated": True,
        "junction_count": len({r["junction_code"] for r in records}),
        "observation_count": len(records),
        "vehicle_count_records": len(records) * len(VEHICLE_CATEGORIES),
        "turning_movement_records": len(records) * 3,
        "total_vehicles": sum(r["total_vehicles"] for r in records),
        "total_pcu": round(sum(r["total_pcu"] for r in records), 2),
    }
    return records, summary


def load_dataset(repo_root: Path, prefer_supabase: bool = True) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Loads the TrafficPulse synthetic dataset from Supabase if configured, else deterministic replica."""
    if prefer_supabase:
        try:
            loaded = load_observations_from_supabase(repo_root)
            if loaded is not None:
                return loaded
        except Exception:
            pass
    return generate_synthetic_dataset()


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    rows, info = load_dataset(root, prefer_supabase=False)
    print(json.dumps(info, indent=2))
