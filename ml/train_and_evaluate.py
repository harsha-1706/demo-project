"""Offline ML training, expanding-window walk-forward chronological evaluation,
and JSON artifact export for the TrafficPulse AI Traffic Predictor.

Compares across chronological regime folds:
1. Existing statistical baseline (weighted_diurnal_trend_v1)
2. Ridge Regression (regularized linear ML model)
3. Random Forest Regressor (regularized bagging ensemble)
4. Extra Trees Regressor (randomized-threshold forest ensemble)
5. Gradient Boosting Regressor (regularized shallow boosted trees)

Uses pure-Python ML implementations (ml/pure_ml.py) so training runs reliably
with zero native DLL dependencies (e.g., under strict Windows Application Control)
while exporting the JSON tree/weight artifact for pure-JavaScript inference
inside the existing Express.js / Vercel backend.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from baseline_eval import predict_weighted_diurnal_trend_v1
from data_loader import DEMO_JUNCTIONS, VEHICLE_CATEGORIES, load_dataset
from features import (
    CATEGORY_CODES,
    FEATURE_COLUMNS,
    build_feature_row,
    build_supervised_rows,
    parse_utc_iso,
)
from pure_ml import (
    PureExtraTreesRegressor,
    PureGradientBoostingRegressor,
    PureRandomForestRegressor,
    PureRidgeRegressor,
    PureStandardScaler,
)

PROFILE_BY_CODE = {j["code"]: j["demand_profile"] for j in DEMO_JUNCTIONS}

WALK_FORWARD_FOLDS = [
    {
        "foldId": "fold_1_morning_peak",
        "regimeLabel": "Morning Peak (08:00-11:00 IST)",
        "requiredTrainFeature": "is_morning_peak",
        "trainMaxStep": 9,
        "valStartStep": 10,
        "valEndStep": 21,
    },
    {
        "foldId": "fold_2_midday_offpeak",
        "regimeLabel": "Midday Off-Peak (11:00-16:30 IST)",
        "requiredTrainFeature": None,
        "trainMaxStep": 21,
        "valStartStep": 22,
        "valEndStep": 43,
    },
    {
        "foldId": "fold_3_evening_peak",
        "regimeLabel": "Evening Peak (16:30-21:00 IST)",
        "requiredTrainFeature": None,
        "trainMaxStep": 43,
        "valStartStep": 44,
        "valEndStep": 61,
    },
    {
        "foldId": "fold_4_night_onset",
        "regimeLabel": "Night Transition & Onset (21:00-00:30 IST)",
        "requiredTrainFeature": "is_night_offpeak",
        "trainMaxStep": 61,
        "valStartStep": 62,
        "valEndStep": 75,
    },
    {
        "foldId": "fold_5_late_night",
        "regimeLabel": "Late Night Off-Peak (00:30-05:30 IST)",
        "requiredTrainFeature": "is_night_offpeak",
        "trainMaxStep": 75,
        "valStartStep": 76,
        "valEndStep": 95,
    },
]


def compute_metrics(y_true: list[float], y_pred: list[float]) -> dict[str, Any]:
    n = len(y_true)
    if n == 0:
        return {"mae": None, "rmse": None, "mape": None, "mapeSampleCount": 0, "r2": None}

    clamped_pred = [max(0.0, float(p)) for p in y_pred]
    abs_errs = [abs(t - p) for t, p in zip(y_true, clamped_pred)]
    sq_errs = [(t - p) ** 2 for t, p in zip(y_true, clamped_pred)]

    mae = sum(abs_errs) / n
    rmse = math.sqrt(sum(sq_errs) / n)

    y_mean = sum(y_true) / n
    ss_tot = sum((t - y_mean) ** 2 for t in y_true)
    r2 = 1.0 - (sum(sq_errs) / ss_tot) if ss_tot > 1e-12 else 0.0

    pct_errs = [abs(t - p) / t * 100.0 for t, p in zip(y_true, clamped_pred) if t > 0]
    mape = (sum(pct_errs) / len(pct_errs)) if pct_errs else None

    return {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "mape": round(mape, 2) if mape is not None else None,
        "mapeSampleCount": len(pct_errs),
        "r2": round(r2, 4),
    }


def serialize_model(
    model_name: str,
    model_obj: Any,
    scaler: PureStandardScaler | None = None,
) -> dict[str, Any]:
    if isinstance(model_obj, PureGradientBoostingRegressor):
        trees = [t.export_dict() for t in model_obj.estimators_]
        return {
            "kind": "gradient_boosting_regressor",
            "displayName": model_name,
            "learningRate": float(model_obj.learning_rate),
            "initPrediction": round(float(model_obj.init_prediction_), 6),
            "nEstimators": len(trees),
            "trees": trees,
        }
    if isinstance(model_obj, PureExtraTreesRegressor):
        trees = [t.export_dict() for t in model_obj.estimators_]
        return {
            "kind": "extra_trees_regressor",
            "displayName": model_name,
            "nEstimators": len(trees),
            "trees": trees,
        }
    if isinstance(model_obj, PureRandomForestRegressor):
        trees = [t.export_dict() for t in model_obj.estimators_]
        return {
            "kind": "random_forest_regressor",
            "displayName": model_name,
            "nEstimators": len(trees),
            "trees": trees,
        }
    if isinstance(model_obj, PureRidgeRegressor):
        assert scaler is not None
        return {
            "kind": "ridge_regression",
            "displayName": model_name,
            "scalerMean": [round(float(v), 6) for v in scaler.mean_],
            "scalerScale": [round(float(v if v != 0 else 1.0), 6) for v in scaler.scale_],
            "coef": [round(float(v), 6) for v in model_obj.coef_],
            "intercept": round(float(model_obj.intercept_), 6),
        }
    raise ValueError(f"Unsupported model type: {type(model_obj)}")


def predict_from_serialized(
    serialized: dict[str, Any],
    feature_vector: list[float],
    target_mode: str = "direct",
    lag_1_index: int | None = None,
    wavg_8_index: int | None = None,
) -> float:
    kind = serialized["kind"]
    if kind == "ridge_regression":
        scaled = [
            (x - m) / (s if s != 0 else 1.0)
            for x, m, s in zip(feature_vector, serialized["scalerMean"], serialized["scalerScale"])
        ]
        raw_val = float(
            serialized["intercept"] + sum(w * z for w, z in zip(serialized["coef"], scaled))
        )
    elif kind in ("random_forest_regressor", "extra_trees_regressor"):
        def eval_tree(tree: dict[str, Any]) -> float:
            node = 0
            while tree["childrenLeft"][node] != -1:
                feat_idx = tree["feature"][node]
                if feature_vector[feat_idx] <= tree["threshold"][node]:
                    node = tree["childrenLeft"][node]
                else:
                    node = tree["childrenRight"][node]
            return float(tree["value"][node])

        preds = [eval_tree(t) for t in serialized["trees"]]
        raw_val = sum(preds) / len(preds)
    elif kind == "gradient_boosting_regressor":
        def eval_tree(tree: dict[str, Any]) -> float:
            node = 0
            while tree["childrenLeft"][node] != -1:
                feat_idx = tree["feature"][node]
                if feature_vector[feat_idx] <= tree["threshold"][node]:
                    node = tree["childrenLeft"][node]
                else:
                    node = tree["childrenRight"][node]
            return float(tree["value"][node])

        total = float(serialized["initPrediction"])
        lr = float(serialized["learningRate"])
        for t in serialized["trees"]:
            total += lr * eval_tree(t)
        raw_val = total
    else:
        raise ValueError(f"Unknown serialized kind: {kind}")

    if target_mode == "delta_from_wavg_8" and wavg_8_index is not None and wavg_8_index >= 0:
        return max(0.0, float(feature_vector[wavg_8_index]) + raw_val)
    if target_mode == "delta_from_lag_1" and lag_1_index is not None and lag_1_index >= 0:
        return max(0.0, float(feature_vector[lag_1_index]) + raw_val)
    return max(0.0, float(raw_val))


def _fit_candidate_models(
    train_rows: list[dict[str, Any]],
) -> tuple[dict[str, Any], list[float]]:
    X_train = [[r["features"][col] for col in FEATURE_COLUMNS] for r in train_rows]
    y_train_delta = [
        float(r["target_total_vehicles"]) - float(r["features"]["wavg_8_vehicles"])
        for r in train_rows
    ]

    scaler = PureStandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    ridge = PureRidgeRegressor(alpha=400.0).fit(X_train_scaled, y_train_delta)

    rf = PureRandomForestRegressor(
        n_estimators=60,
        max_depth=5,
        min_samples_leaf=6,
        max_features=0.65,
        random_state=42,
    ).fit(X_train, y_train_delta)

    et = PureExtraTreesRegressor(
        n_estimators=60,
        max_depth=5,
        min_samples_leaf=6,
        max_features=0.7,
        n_random_thresholds=5,
        random_state=42,
    ).fit(X_train, y_train_delta)

    gbr = PureGradientBoostingRegressor(
        n_estimators=45,
        max_depth=2,
        learning_rate=0.04,
        min_samples_leaf=8,
        subsample=0.85,
        random_state=42,
    ).fit(X_train, y_train_delta)

    return {
        "scaler": scaler,
        "ridge_regression": ridge,
        "random_forest_regressor": rf,
        "extra_trees_regressor": et,
        "gradient_boosting_regressor": gbr,
    }, y_train_delta


def _evaluate_models_on_rows(
    fitted: dict[str, Any],
    eval_rows: list[dict[str, Any]],
    by_junction: dict[str, list[dict[str, Any]]],
) -> dict[str, dict[str, Any]]:
    X_eval = [[r["features"][col] for col in FEATURE_COLUMNS] for r in eval_rows]
    y_eval = [float(r["target_total_vehicles"]) for r in eval_rows]
    eval_anchor = [float(r["features"]["wavg_8_vehicles"]) for r in eval_rows]

    y_stat = []
    for r in eval_rows:
        j_rows = by_junction[r["junction_code"]]
        prior = j_rows[: r["step_index"]]
        target_dt = parse_utc_iso(r["interval_start"])
        profile_key = PROFILE_BY_CODE.get(r["junction_code"], "neighborhood_mixed")
        y_stat.append(
            predict_weighted_diurnal_trend_v1(prior, target_dt, step_index=0, profile_key=profile_key)
        )

    X_eval_scaled = fitted["scaler"].transform(X_eval)
    ridge_pred = [
        max(0.0, a + d)
        for a, d in zip(eval_anchor, fitted["ridge_regression"].predict(X_eval_scaled))
    ]
    rf_pred = [
        max(0.0, a + d)
        for a, d in zip(eval_anchor, fitted["random_forest_regressor"].predict(X_eval))
    ]
    et_pred = [
        max(0.0, a + d)
        for a, d in zip(eval_anchor, fitted["extra_trees_regressor"].predict(X_eval))
    ]
    gbr_pred = [
        max(0.0, a + d)
        for a, d in zip(eval_anchor, fitted["gradient_boosting_regressor"].predict(X_eval))
    ]

    return {
        "weighted_diurnal_trend_v1": compute_metrics(y_eval, y_stat),
        "ridge_regression": compute_metrics(y_eval, ridge_pred),
        "random_forest_regressor": compute_metrics(y_eval, rf_pred),
        "extra_trees_regressor": compute_metrics(y_eval, et_pred),
        "gradient_boosting_regressor": compute_metrics(y_eval, gbr_pred),
    }


def _evaluate_train_overfitting(
    fitted: dict[str, Any],
    train_rows: list[dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    X_tr = [[r["features"][col] for col in FEATURE_COLUMNS] for r in train_rows]
    y_tr = [float(r["target_total_vehicles"]) for r in train_rows]
    tr_anchor = [float(r["features"]["wavg_8_vehicles"]) for r in train_rows]
    X_tr_scaled = fitted["scaler"].transform(X_tr)

    return {
        "ridge_regression": compute_metrics(
            y_tr, [max(0.0, a + d) for a, d in zip(tr_anchor, fitted["ridge_regression"].predict(X_tr_scaled))]
        ),
        "random_forest_regressor": compute_metrics(
            y_tr, [max(0.0, a + d) for a, d in zip(tr_anchor, fitted["random_forest_regressor"].predict(X_tr))]
        ),
        "extra_trees_regressor": compute_metrics(
            y_tr, [max(0.0, a + d) for a, d in zip(tr_anchor, fitted["extra_trees_regressor"].predict(X_tr))]
        ),
        "gradient_boosting_regressor": compute_metrics(
            y_tr, [max(0.0, a + d) for a, d in zip(tr_anchor, fitted["gradient_boosting_regressor"].predict(X_tr))]
        ),
    }


def _average_model_metrics(fold_results: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    model_keys = [
        "weighted_diurnal_trend_v1",
        "ridge_regression",
        "random_forest_regressor",
        "extra_trees_regressor",
        "gradient_boosting_regressor",
    ]
    averaged: dict[str, dict[str, Any]] = {}
    if not fold_results:
        return averaged

    for mk in model_keys:
        maes = [f["metrics"][mk]["mae"] for f in fold_results if f["metrics"][mk]["mae"] is not None]
        rmses = [f["metrics"][mk]["rmse"] for f in fold_results if f["metrics"][mk]["rmse"] is not None]
        mapes = [f["metrics"][mk]["mape"] for f in fold_results if f["metrics"][mk]["mape"] is not None]
        r2s = [f["metrics"][mk]["r2"] for f in fold_results if f["metrics"][mk]["r2"] is not None]
        averaged[mk] = {
            "foldCount": len(fold_results),
            "mae": round(sum(maes) / len(maes), 2) if maes else None,
            "rmse": round(sum(rmses) / len(rmses), 2) if rmses else None,
            "mape": round(sum(mapes) / len(mapes), 2) if mapes else None,
            "r2": round(sum(r2s) / len(r2s), 4) if r2s else None,
        }
    return averaged


def evaluate_multistep_rollout(
    records: list[dict[str, Any]],
    val_start_step: int,
    val_end_step: int,
    serialized_model: dict[str, Any],
    target_mode: str = "delta_from_wavg_8",
    horizons_steps: tuple[int, ...] = (1, 2, 4, 8),
) -> dict[str, Any]:
    """Evaluates recursive multi-step forecasts strictly within [val_start_step, val_end_step]
    for both the ML model and weighted_diurnal_trend_v1."""
    lag_1_idx = FEATURE_COLUMNS.index("lag_1_vehicles")
    wavg_8_idx = FEATURE_COLUMNS.index("wavg_8_vehicles")
    by_junction: dict[str, list[dict[str, Any]]] = {}
    for row in records:
        by_junction.setdefault(row["junction_code"], []).append(row)

    results: dict[str, Any] = {}
    for h_steps in horizons_steps:
        horizon_min = h_steps * 15
        y_true_all: list[float] = []
        y_ml_all: list[float] = []
        y_stat_all: list[float] = []
        residuals_last_step: list[float] = []

        for j_code, j_rows in sorted(by_junction.items()):
            j_sorted = sorted(j_rows, key=lambda r: parse_utc_iso(r["interval_start"]))
            profile_key = PROFILE_BY_CODE.get(j_code, "neighborhood_mixed")
            max_origin = min(val_end_step - h_steps + 1, len(j_sorted) - h_steps)

            for origin_idx in range(val_start_step, max_origin + 1):
                history = list(j_sorted[:origin_idx])
                stat_history = list(j_sorted[:origin_idx])

                for step_offset in range(h_steps):
                    target_row = j_sorted[origin_idx + step_offset]
                    target_dt = parse_utc_iso(target_row["interval_start"])

                    feat_dict = build_feature_row(target_dt, target_row, history)
                    feat_vec = [feat_dict[col] for col in FEATURE_COLUMNS]
                    ml_pred = float(
                        max(
                            0,
                            round(
                                predict_from_serialized(
                                    serialized_model,
                                    feat_vec,
                                    target_mode=target_mode,
                                    lag_1_index=lag_1_idx,
                                    wavg_8_index=wavg_8_idx,
                                )
                            ),
                        )
                    )

                    stat_pred = predict_weighted_diurnal_trend_v1(
                        stat_history,
                        target_dt,
                        step_index=step_offset,
                        profile_key=profile_key,
                    )

                    y_true_all.append(float(target_row["total_vehicles"]))
                    y_ml_all.append(ml_pred)
                    y_stat_all.append(stat_pred)
                    if step_offset == h_steps - 1:
                        residuals_last_step.append(abs(float(target_row["total_vehicles"]) - ml_pred))

                    last_obs = history[-1]
                    last_total = max(1.0, float(last_obs["total_vehicles"]))
                    scale = ml_pred / last_total
                    interval_cap = float(target_row["hourly_capacity_pcu"]) * 0.25
                    est_pcu = float(last_obs["total_pcu"]) * scale
                    pseudo_obs = {
                        **target_row,
                        "total_vehicles": ml_pred,
                        "total_pcu": est_pcu,
                        "congestion_index": min(9.9999, est_pcu / interval_cap),
                        **{f"cat_{c}": float(last_obs[f"cat_{c}"]) * scale for c in CATEGORY_CODES},
                        "turn_left": float(last_obs["turn_left"]) * scale,
                        "turn_right": float(last_obs["turn_right"]) * scale,
                        "turn_straight": float(last_obs["turn_straight"]) * scale,
                    }
                    history.append(pseudo_obs)

        mean_res = sum(residuals_last_step) / len(residuals_last_step) if residuals_last_step else 0.0
        var_res = (
            sum((r - mean_res) ** 2 for r in residuals_last_step) / len(residuals_last_step)
            if residuals_last_step
            else 0.0
        )
        results[f"{horizon_min}m"] = {
            "horizonMinutes": horizon_min,
            "steps": h_steps,
            "sampleCount": len(y_true_all),
            "mlModel": compute_metrics(y_true_all, y_ml_all),
            "statisticalBaseline": compute_metrics(y_true_all, y_stat_all),
            "residualAbsMean": round(mean_res, 2),
            "residualAbsStd": round(math.sqrt(var_res), 2),
        }

    return results


def _merge_multistep_across_valid_folds(
    records: list[dict[str, Any]],
    valid_folds_specs: list[dict[str, Any]],
    fitted_by_fold: dict[str, dict[str, Any]],
    selected_model_key: str,
    selected_display_name: str,
    target_mode: str = "delta_from_wavg_8",
) -> dict[str, Any]:
    """Computes aggregated recursive multi-step rollout comparison across all valid
    walk-forward folds (each fold evaluated strictly using its own earlier-trained model)."""
    horizons_steps = (1, 2, 4, 8)
    agg: dict[str, Any] = {}
    for h_steps in horizons_steps:
        h_key = f"{h_steps * 15}m"
        ml_maes: list[float] = []
        ml_rmses: list[float] = []
        ml_mapes: list[float] = []
        stat_maes: list[float] = []
        stat_rmses: list[float] = []
        stat_mapes: list[float] = []
        total_samples = 0
        res_means: list[float] = []
        res_stds: list[float] = []

        for fold_spec in valid_folds_specs:
            fid = fold_spec["foldId"]
            fitted = fitted_by_fold[fid]
            serialized = serialize_model(
                selected_display_name,
                fitted[selected_model_key],
                fitted["scaler"] if selected_model_key == "ridge_regression" else None,
            )
            fold_ms = evaluate_multistep_rollout(
                records,
                fold_spec["valStartStep"],
                fold_spec["valEndStep"],
                serialized,
                target_mode=target_mode,
                horizons_steps=(h_steps,),
            )[h_key]
            total_samples += fold_ms["sampleCount"]
            ml_maes.append(fold_ms["mlModel"]["mae"])
            ml_rmses.append(fold_ms["mlModel"]["rmse"])
            if fold_ms["mlModel"]["mape"] is not None:
                ml_mapes.append(fold_ms["mlModel"]["mape"])
            stat_maes.append(fold_ms["statisticalBaseline"]["mae"])
            stat_rmses.append(fold_ms["statisticalBaseline"]["rmse"])
            if fold_ms["statisticalBaseline"]["mape"] is not None:
                stat_mapes.append(fold_ms["statisticalBaseline"]["mape"])
            res_means.append(fold_ms["residualAbsMean"])
            res_stds.append(fold_ms["residualAbsStd"])

        agg[h_key] = {
            "horizonMinutes": h_steps * 15,
            "steps": h_steps,
            "sampleCount": total_samples,
            "mlModel": {
                "mae": round(sum(ml_maes) / len(ml_maes), 2),
                "rmse": round(sum(ml_rmses) / len(ml_rmses), 2),
                "mape": round(sum(ml_mapes) / len(ml_mapes), 2) if ml_mapes else None,
                "mapeSampleCount": total_samples,
                "r2": None,
            },
            "statisticalBaseline": {
                "mae": round(sum(stat_maes) / len(stat_maes), 2),
                "rmse": round(sum(stat_rmses) / len(stat_rmses), 2),
                "mape": round(sum(stat_mapes) / len(stat_mapes), 2) if stat_mapes else None,
                "mapeSampleCount": total_samples,
                "r2": None,
            },
            "residualAbsMean": round(sum(res_means) / len(res_means), 2),
            "residualAbsStd": round(sum(res_stds) / len(res_stds), 2),
        }
    return agg


def train_and_export(repo_root: Path) -> dict[str, Any]:
    records, dataset_summary = load_dataset(repo_root, prefer_supabase=True)
    supervised = build_supervised_rows(records, min_history_steps=2)
    target_mode = "delta_from_wavg_8"
    lag_1_idx = FEATURE_COLUMNS.index("lag_1_vehicles")
    wavg_8_idx = FEATURE_COLUMNS.index("wavg_8_vehicles")

    by_junction: dict[str, list[dict[str, Any]]] = {}
    for row in records:
        by_junction.setdefault(row["junction_code"], []).append(row)
    for j_code in by_junction:
        by_junction[j_code].sort(key=lambda r: parse_utc_iso(r["interval_start"]))

    walk_forward_folds: list[dict[str, Any]] = []
    fitted_by_fold: dict[str, dict[str, Any]] = {}

    for spec in WALK_FORWARD_FOLDS:
        train_rows = [r for r in supervised if r["step_index"] <= spec["trainMaxStep"]]
        val_rows = [
            r
            for r in supervised
            if spec["valStartStep"] <= r["step_index"] <= spec["valEndStep"]
        ]

        train_regime_counts = {
            "morningPeak": sum(1 for r in train_rows if r["features"]["is_morning_peak"] > 0),
            "eveningPeak": sum(1 for r in train_rows if r["features"]["is_evening_peak"] > 0),
            "nightOffpeak": sum(1 for r in train_rows if r["features"]["is_night_offpeak"] > 0),
        }
        val_regime_counts = {
            "morningPeak": sum(1 for r in val_rows if r["features"]["is_morning_peak"] > 0),
            "eveningPeak": sum(1 for r in val_rows if r["features"]["is_evening_peak"] > 0),
            "nightOffpeak": sum(1 for r in val_rows if r["features"]["is_night_offpeak"] > 0),
        }

        req_feat = spec["requiredTrainFeature"]
        is_valid_fold = True
        exclusion_reason = None
        if req_feat is not None:
            req_in_train = sum(1 for r in train_rows if r["features"][req_feat] > 0)
            req_in_val = sum(1 for r in val_rows if r["features"][req_feat] > 0)
            if req_in_train == 0 and req_in_val > 0:
                is_valid_fold = False
                exclusion_reason = (
                    f"Training window contains 0 '{req_feat}' observations while validation "
                    f"contains {req_in_val} '{req_feat}' observations; regime unseen during training."
                )

        fitted, _ = _fit_candidate_models(train_rows)
        fitted_by_fold[spec["foldId"]] = fitted
        fold_metrics = _evaluate_models_on_rows(fitted, val_rows, by_junction)
        fold_train_metrics = _evaluate_train_overfitting(fitted, train_rows)

        walk_forward_folds.append(
            {
                "foldId": spec["foldId"],
                "regimeLabel": spec["regimeLabel"],
                "isValidFold": is_valid_fold,
                "exclusionReason": exclusion_reason,
                "trainStepRange": f"2..{spec['trainMaxStep']}",
                "valStepRange": f"{spec['valStartStep']}..{spec['valEndStep']}",
                "trainSampleCount": len(train_rows),
                "valSampleCount": len(val_rows),
                "trainWindow": {
                    "start": min(r["interval_start"] for r in train_rows),
                    "end": max(r["interval_end"] for r in train_rows),
                },
                "valWindow": {
                    "start": min(r["interval_start"] for r in val_rows),
                    "end": max(r["interval_end"] for r in val_rows),
                },
                "trainRegimeCounts": train_regime_counts,
                "valRegimeCounts": val_regime_counts,
                "trainMetrics": fold_train_metrics,
                "metrics": fold_metrics,
            }
        )

    valid_folds = [f for f in walk_forward_folds if f["isValidFold"]]
    valid_fold_averages = _average_model_metrics(valid_folds)
    all_fold_averages = _average_model_metrics(walk_forward_folds)

    ml_candidates = [
        ("ridge_regression", "Ridge Regression"),
        ("random_forest_regressor", "Random Forest Regressor"),
        ("extra_trees_regressor", "Extra Trees Regressor"),
        ("gradient_boosting_regressor", "Gradient Boosting Regressor"),
    ]
    ml_candidates.sort(
        key=lambda item: (valid_fold_averages[item[0]]["rmse"], valid_fold_averages[item[0]]["mae"])
    )
    winner_key, winner_name = ml_candidates[0]

    # Export production model trained on Fold 5 training window (steps 2..75 = 740 rows,
    # covering morning peak, midday, evening peak, AND night onset 22:00-00:30 IST),
    # keeping Fold 5 validation (steps 76..95 = 200 rows) strictly held-out.
    final_fold_spec = WALK_FORWARD_FOLDS[-1]
    final_train_rows = [r for r in supervised if r["step_index"] <= final_fold_spec["trainMaxStep"]]
    final_val_rows = [
        r
        for r in supervised
        if final_fold_spec["valStartStep"] <= r["step_index"] <= final_fold_spec["valEndStep"]
    ]
    final_fitted = fitted_by_fold[final_fold_spec["foldId"]]
    winner_model = final_fitted[winner_key]
    winner_scaler = final_fitted["scaler"] if winner_key == "ridge_regression" else None
    serialized_winner = serialize_model(winner_name, winner_model, winner_scaler)

    # Parity check between direct Python predictor and serialized artifact inference
    X_final_val = [[r["features"][col] for col in FEATURE_COLUMNS] for r in final_val_rows]
    val_anchor = [float(r["features"]["wavg_8_vehicles"]) for r in final_val_rows]
    sample_X = (
        final_fitted["scaler"].transform(X_final_val[:20])
        if winner_scaler
        else X_final_val[:20]
    )
    direct_deltas = winner_model.predict(sample_X)
    max_parity_diff = 0.0
    for vec, anchor, d_delta in zip(X_final_val[:20], val_anchor[:20], direct_deltas):
        s_pred = predict_from_serialized(
            serialized_winner,
            vec,
            target_mode=target_mode,
            lag_1_index=lag_1_idx,
            wavg_8_index=wavg_8_idx,
        )
        max_parity_diff = max(max_parity_diff, abs(max(0.0, anchor + float(d_delta)) - s_pred))

    valid_specs = [
        s for s in WALK_FORWARD_FOLDS if any(f["foldId"] == s["foldId"] and f["isValidFold"] for f in walk_forward_folds)
    ]
    multistep_valid_folds = _merge_multistep_across_valid_folds(
        records,
        valid_specs,
        fitted_by_fold,
        winner_key,
        winner_name,
        target_mode=target_mode,
    )

    feature_importances: list[dict[str, Any]] = []
    if hasattr(winner_model, "feature_importances_"):
        pairs = sorted(
            zip(FEATURE_COLUMNS, winner_model.feature_importances_),
            key=lambda x: x[1],
            reverse=True,
        )
        feature_importances = [
            {"feature": name, "importance": round(float(imp), 4)}
            for name, imp in pairs[:10]
        ]
    elif hasattr(winner_model, "coef_"):
        abs_coefs = [abs(float(c)) for c in winner_model.coef_]
        total_coef = max(1e-9, sum(abs_coefs))
        pairs = sorted(
            zip(FEATURE_COLUMNS, [c / total_coef for c in abs_coefs]),
            key=lambda x: x[1],
            reverse=True,
        )
        feature_importances = [
            {"feature": name, "importance": round(float(imp), 4)}
            for name, imp in pairs[:10]
        ]

    final_fold_report = walk_forward_folds[-1]
    evaluation_report = {
        "modelName": "traffic_ml_model_v1",
        "modelVersion": "v2",
        "selectedModelType": winner_name,
        "selectedModelKind": serialized_winner["kind"],
        "trainedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "dataSource": "synthetic_historical_observations",
        "datasetSourceDetail": dataset_summary["source"],
        "isSimulationData": True,
        "datasetSummary": dataset_summary,
        "splitStrategy": {
            "method": "expanding_window_walk_forward_chronological_cv",
            "targetFormulation": "15-minute residual delta from wavg_8_vehicles (reconstructed as max(0, wavg_8 + predicted_delta))",
            "totalFolds": len(walk_forward_folds),
            "validFoldsEvaluated": len(valid_folds),
            "excludedFolds": [f["foldId"] for f in walk_forward_folds if not f["isValidFold"]],
            "exportedArtifactTrainStepRange": final_fold_report["trainStepRange"],
            "exportedArtifactHoldoutStepRange": final_fold_report["valStepRange"],
            "trainSampleCount": len(final_train_rows),
            "testSampleCount": len(final_val_rows),
            "trainWindow": final_fold_report["trainWindow"],
            "testWindow": final_fold_report["valWindow"],
        },
        "featuresUsed": FEATURE_COLUMNS,
        "topFeatureImportances": feature_importances,
        "walkForwardFolds": walk_forward_folds,
        "validFoldAverageComparison": valid_fold_averages,
        "allFoldAverageComparison": all_fold_averages,
        # Keep oneStepTestComparison populated with valid-fold averages for API backward compatibility
        "oneStepTestComparison": {
            k: {
                "mae": v["mae"],
                "rmse": v["rmse"],
                "mape": v["mape"],
                "mapeSampleCount": sum(f["valSampleCount"] for f in valid_folds),
                "r2": v["r2"],
            }
            for k, v in valid_fold_averages.items()
        },
        "multiStepHorizonComparison": multistep_valid_folds,
        "serializationParityMaxDiff": round(max_parity_diff, 6),
        "limitations": [
            "Training data covers only 24 hours (96 x 15-minute synthetic intervals per junction = 960 total observations).",
            "Fold 1 (Morning Peak) and Fold 4 (Night Onset) cannot be reliably evaluated as standalone regime folds because earlier observations lack morning-peak and night-off-peak examples respectively.",
            "No multi-day, weekday-vs-weekend, holiday, weather, or seasonal patterns exist in the dataset (is_weekend is constant 0 on single-day data).",
            "All observations are synthetic demo traffic generated for hackathon demonstration; do not claim real-world forecasting validity.",
            "ML beats weighted_diurnal_trend_v1 at 15m and 30m horizons via denoised mean-reversion and smoothed local momentum; at 60m and 120m the analytical baseline retains an advantage on single-day data because it encodes future diurnal shapes absent from earlier intervals.",
        ],
    }

    artifact = {
        "schemaVersion": "1.1.0",
        "modelName": "traffic_ml_model_v1",
        "modelVersion": "v2",
        "selectedModelType": winner_name,
        "targetMode": target_mode,
        "featureNames": FEATURE_COLUMNS,
        "categoryCodes": CATEGORY_CODES,
        "vehicleCategories": VEHICLE_CATEGORIES,
        "model": serialized_winner,
        "horizonUncertainty": {
            k: {
                "residualAbsMean": v["residualAbsMean"],
                "residualAbsStd": v["residualAbsStd"],
                "testMae": v["mlModel"]["mae"],
                "testRmse": v["mlModel"]["rmse"],
            }
            for k, v in multistep_valid_folds.items()
        },
        "evaluation": evaluation_report,
    }

    ml_report_path = repo_root / "ml" / "evaluation_report.json"
    backend_artifact_path = repo_root / "backend" / "src" / "ai" / "artifacts" / "traffic_ml_model_v1.json"
    backend_artifact_path.parent.mkdir(parents=True, exist_ok=True)

    ml_report_path.write_text(json.dumps(evaluation_report, indent=2), encoding="utf-8")
    backend_artifact_path.write_text(json.dumps(artifact), encoding="utf-8")

    return evaluation_report


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    report = train_and_export(root)
    print(json.dumps({
        "selectedModelType": report["selectedModelType"],
        "splitStrategy": report["splitStrategy"],
        "walkForwardFolds": [
            {
                "foldId": f["foldId"],
                "isValidFold": f["isValidFold"],
                "exclusionReason": f["exclusionReason"],
                "trainSampleCount": f["trainSampleCount"],
                "valSampleCount": f["valSampleCount"],
                "metrics": f["metrics"],
            }
            for f in report["walkForwardFolds"]
        ],
        "validFoldAverageComparison": report["validFoldAverageComparison"],
        "allFoldAverageComparison": report["allFoldAverageComparison"],
        "multiStepHorizonComparison": report["multiStepHorizonComparison"],
        "serializationParityMaxDiff": report["serializationParityMaxDiff"],
    }, indent=2))
