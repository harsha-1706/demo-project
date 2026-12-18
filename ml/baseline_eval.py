"""Python mirror of TrafficPulse's existing weighted_diurnal_trend_v1 baseline
for fair, apples-to-apples evaluation on the exact same chronological test split.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Any

from data_loader import (
    _allocate_integer_counts,
    _get_category_weights_for_hour,
    _get_diurnal_demand_factor,
    _js_round,
)
from features import IST_OFFSET, parse_utc_iso


def compute_weighted_recent_average(values_newest_first: list[float], decay: float = 0.72) -> float:
    if not values_newest_first:
        return 0.0
    weighted_sum = 0.0
    total_weight = 0.0
    for idx, val in enumerate(values_newest_first):
        w = decay**idx
        weighted_sum += float(val) * w
        total_weight += w
    return weighted_sum / total_weight if total_weight > 0 else 0.0


def compute_damped_trend_delta(values_newest_first: list[float]) -> float:
    if len(values_newest_first) < 4:
        return 0.0
    recent_mean = (float(values_newest_first[0]) + float(values_newest_first[1])) / 2.0
    prior_mean = (float(values_newest_first[2]) + float(values_newest_first[3])) / 2.0
    raw_slope_per_step = (recent_mean - prior_mean) / 2.0
    max_step_delta = max(1.0, recent_mean * 0.2)
    damped = raw_slope_per_step * 0.45
    return max(-max_step_delta, min(max_step_delta, damped))


def find_matching_tod_observations(
    prior_obs_newest_first: list[dict[str, Any]],
    target_start: datetime,
) -> list[dict[str, Any]]:
    target_ist = target_start + IST_OFFSET
    target_minutes = target_ist.hour * 60 + target_ist.minute

    exact = []
    for obs in prior_obs_newest_first:
        obs_ist = parse_utc_iso(obs["interval_start"]) + IST_OFFSET
        if obs_ist.hour * 60 + obs_ist.minute == target_minutes:
            exact.append(obs)
    if exact:
        return exact

    near = []
    for obs in prior_obs_newest_first:
        obs_ist = parse_utc_iso(obs["interval_start"]) + IST_OFFSET
        obs_minutes = obs_ist.hour * 60 + obs_ist.minute
        raw_diff = abs(obs_minutes - target_minutes)
        circular_diff = min(raw_diff, 1440 - raw_diff)
        if circular_diff <= 15:
            near.append(obs)
    return near


def predict_weighted_diurnal_trend_v1(
    prior_obs_asc: list[dict[str, Any]],
    target_start: datetime,
    step_index: int = 0,
    profile_key: str = "neighborhood_mixed",
) -> float:
    """Reproduces weighted_diurnal_trend_v1 total_vehicles prediction for a target interval."""
    prior_newest_first = list(reversed(prior_obs_asc))
    recent_slice = prior_newest_first[:8]
    recent_totals = [float(obs["total_vehicles"]) for obs in recent_slice]
    recent_weighted_avg = compute_weighted_recent_average(recent_totals)
    trend_per_step = compute_damped_trend_delta(recent_totals)

    origin_dt = parse_utc_iso(prior_newest_first[0]["interval_end"])
    origin_ist = origin_dt + IST_OFFSET
    origin_diurnal = _get_diurnal_demand_factor(origin_ist.hour, origin_ist.minute, profile_key)

    target_ist = target_start + IST_OFFSET
    trend_decay = 0.8**step_index
    short_term_proj = max(0.0, recent_weighted_avg + trend_per_step * (step_index + 1) * trend_decay)

    matching_tod = find_matching_tod_observations(prior_newest_first, target_start)
    if recent_weighted_avg == 0 and all(float(o["total_vehicles"]) == 0 for o in matching_tod):
        return 0.0
    if matching_tod:
        tod_mean = sum(float(o["total_vehicles"]) for o in matching_tod) / len(matching_tod)
        tod_weight = min(0.6, 0.25 + step_index * 0.05)
        return float(max(0, _js_round((1.0 - tod_weight) * short_term_proj + tod_weight * tod_mean)))

    target_diurnal = _get_diurnal_demand_factor(target_ist.hour, target_ist.minute, profile_key)
    relative_slope = max(0.55, min(1.65, target_diurnal / max(0.1, origin_diurnal)))
    slope_weight = min(0.65, 0.2 + step_index * 0.07)
    blended_multiplier = (1.0 - slope_weight) * 1.0 + slope_weight * relative_slope
    return float(max(0, _js_round(short_term_proj * blended_multiplier)))
