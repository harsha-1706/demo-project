"""Leak-free feature engineering for TrafficPulse AI Traffic Predictor (Phase 10 V2).

All lag, exponential-weighted, rolling, and momentum features for target interval t
are computed strictly from completed intervals <= t - 1. Temporal regime and weekend
indicators for interval t are deterministic calendar properties known at prediction time.

Design notes (diagnosed in Phase 10):
- Excludes raw linear/Fourier ist_hour polynomials that extrapolate destructively across
  unseen daytime regimes when trained chronologically on a single 24-hour dataset.
- Computes 0.72-decay exponentially weighted 8-interval moving average (wavg_8_vehicles),
  mean-reversion delta (delta_1_wavg), smoothed multi-step momentum (slope_2_vehicles,
  slope_long_vehicles), and capacity-normalized load factors for cross-junction invariance.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any

IST_OFFSET = timedelta(hours=5, minutes=30)

FEATURE_COLUMNS = [
    "is_morning_peak",
    "is_evening_peak",
    "is_night_offpeak",
    "is_weekend",
    "lane_count",
    "hourly_capacity_pcu",
    "interval_capacity_pcu",
    "is_flyover_interchange",
    "is_signalized_4way",
    "is_signalized_3way",
    "is_roundabout",
    "lag_1_vehicles",
    "lag_2_vehicles",
    "lag_3_vehicles",
    "lag_4_vehicles",
    "wavg_8_vehicles",
    "rolling_mean_4_vehicles",
    "rolling_std_4_vehicles",
    "rolling_mean_8_vehicles",
    "lag_delta_1_2",
    "slope_2_vehicles",
    "slope_long_vehicles",
    "delta_1_wavg",
    "lag_1_congestion_index",
    "lag_1_car_share",
    "lag_1_two_wheeler_share",
    "lag_1_heavy_share",
    "lag_1_straight_share",
    "lag_1_load_factor",
    "wavg_8_load_factor",
    "rolling_mean_4_load_factor",
    "slope_2_load_factor",
]

CATEGORY_CODES = [
    "car",
    "two_wheeler",
    "three_wheeler",
    "bus",
    "lcv",
    "truck",
    "bicycle",
]


def parse_utc_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(timezone.utc)


def compute_temporal_features(target_start: datetime) -> dict[str, float]:
    ist_dt = target_start + IST_OFFSET
    hour_decimal = ist_dt.hour + ist_dt.minute / 60.0

    return {
        "is_morning_peak": 1.0 if 8.0 <= hour_decimal <= 10.75 else 0.0,
        "is_evening_peak": 1.0 if 17.5 <= hour_decimal <= 20.75 else 0.0,
        "is_night_offpeak": 1.0 if (hour_decimal >= 22.0 or hour_decimal < 6.0) else 0.0,
        "is_weekend": 1.0 if ist_dt.weekday() >= 5 else 0.0,
    }


def compute_junction_static_features(junction: dict[str, Any]) -> dict[str, float]:
    hourly_cap = float(junction["hourly_capacity_pcu"])
    j_type = str(junction.get("junction_type", "signalized_4way"))
    return {
        "lane_count": float(junction["lane_count"]),
        "hourly_capacity_pcu": hourly_cap,
        "interval_capacity_pcu": hourly_cap * 0.25,
        "is_flyover_interchange": 1.0 if j_type == "flyover_interchange" else 0.0,
        "is_signalized_4way": 1.0 if j_type == "signalized_4way" else 0.0,
        "is_signalized_3way": 1.0 if j_type == "signalized_3way" else 0.0,
        "is_roundabout": 1.0 if j_type == "roundabout" else 0.0,
    }


def compute_lag_features(prior_history_asc: list[dict[str, Any]]) -> dict[str, float]:
    """Computes lag, weighted moving average, and momentum features strictly from
    observations ordered oldest -> newest prior to the target interval."""
    if not prior_history_asc:
        raise ValueError("At least 1 prior observation is required to engineer lag features.")

    totals = [float(obs["total_vehicles"]) for obs in prior_history_asc]
    lag_1 = totals[-1]
    lag_2 = totals[-2] if len(totals) >= 2 else lag_1
    lag_3 = totals[-3] if len(totals) >= 3 else lag_2
    lag_4 = totals[-4] if len(totals) >= 4 else lag_3

    last_4 = totals[-4:]
    last_8 = totals[-8:]
    mean_4 = sum(last_4) / len(last_4)
    var_4 = sum((v - mean_4) ** 2 for v in last_4) / len(last_4)
    std_4 = math.sqrt(var_4)
    mean_8 = sum(last_8) / len(last_8)

    w_sum = 0.0
    w_tot = 0.0
    for idx, val in enumerate(reversed(last_8)):
        w = 0.72**idx
        w_sum += val * w
        w_tot += w
    wavg_8 = w_sum / w_tot if w_tot > 0 else lag_1

    recent_2_mean = 0.5 * (lag_1 + lag_2)
    prior_2_mean = 0.5 * (lag_3 + lag_4)
    slope_2 = (recent_2_mean - prior_2_mean) / 2.0
    slope_long = (mean_4 - mean_8) / 4.0

    latest = prior_history_asc[-1]
    latest_total = max(1.0, float(latest["total_vehicles"]))
    car_share = float(latest.get("cat_car", 0)) / latest_total
    two_wheeler_share = float(latest.get("cat_two_wheeler", 0)) / latest_total
    heavy_count = (
        float(latest.get("cat_bus", 0))
        + float(latest.get("cat_lcv", 0))
        + float(latest.get("cat_truck", 0))
    )
    heavy_share = heavy_count / latest_total

    turn_total = (
        float(latest.get("turn_left", 0))
        + float(latest.get("turn_right", 0))
        + float(latest.get("turn_straight", 0))
    )
    if turn_total > 0:
        straight_share = float(latest.get("turn_straight", 0)) / turn_total
    else:
        straight_share = 0.52

    return {
        "lag_1_vehicles": lag_1,
        "lag_2_vehicles": lag_2,
        "lag_3_vehicles": lag_3,
        "lag_4_vehicles": lag_4,
        "wavg_8_vehicles": wavg_8,
        "rolling_mean_4_vehicles": mean_4,
        "rolling_std_4_vehicles": std_4,
        "rolling_mean_8_vehicles": mean_8,
        "lag_delta_1_2": lag_1 - lag_2,
        "slope_2_vehicles": slope_2,
        "slope_long_vehicles": slope_long,
        "delta_1_wavg": lag_1 - wavg_8,
        "lag_1_congestion_index": float(latest["congestion_index"]),
        "lag_1_car_share": car_share,
        "lag_1_two_wheeler_share": two_wheeler_share,
        "lag_1_heavy_share": heavy_share,
        "lag_1_straight_share": straight_share,
    }


def build_feature_row(
    target_start: datetime,
    junction: dict[str, Any],
    prior_history_asc: list[dict[str, Any]],
) -> dict[str, float]:
    features: dict[str, float] = {}
    features.update(compute_temporal_features(target_start))
    features.update(compute_junction_static_features(junction))
    features.update(compute_lag_features(prior_history_asc))

    cap = max(1.0, features["interval_capacity_pcu"])
    features["lag_1_load_factor"] = features["lag_1_vehicles"] / cap
    features["wavg_8_load_factor"] = features["wavg_8_vehicles"] / cap
    features["rolling_mean_4_load_factor"] = features["rolling_mean_4_vehicles"] / cap
    features["slope_2_load_factor"] = features["slope_2_vehicles"] / cap
    return features


def build_supervised_rows(
    records: list[dict[str, Any]],
    min_history_steps: int = 4,
) -> list[dict[str, Any]]:
    """Builds leak-free supervised learning rows grouped by junction and sorted chronologically."""
    by_junction: dict[str, list[dict[str, Any]]] = {}
    for row in records:
        by_junction.setdefault(row["junction_code"], []).append(row)

    supervised: list[dict[str, Any]] = []
    for junction_code, j_rows in sorted(by_junction.items()):
        j_rows_sorted = sorted(j_rows, key=lambda r: parse_utc_iso(r["interval_start"]))
        for idx in range(min_history_steps, len(j_rows_sorted)):
            current = j_rows_sorted[idx]
            prior_history = j_rows_sorted[:idx]
            target_dt = parse_utc_iso(current["interval_start"])
            feat = build_feature_row(target_dt, current, prior_history)

            supervised.append(
                {
                    "junction_code": junction_code,
                    "interval_start": current["interval_start"],
                    "interval_end": current["interval_end"],
                    "step_index": idx,
                    "features": feat,
                    "target_total_vehicles": float(current["total_vehicles"]),
                    "target_total_pcu": float(current["total_pcu"]),
                    "target_congestion_index": float(current["congestion_index"]),
                    "target_categories": {
                        code: float(current[f"cat_{code}"]) for code in CATEGORY_CODES
                    },
                }
            )

    supervised.sort(key=lambda item: (parse_utc_iso(item["interval_start"]), item["junction_code"]))
    return supervised
