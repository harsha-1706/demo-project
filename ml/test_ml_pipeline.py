"""Automated tests for the TrafficPulse ML data loader, feature engineering,
chronological split integrity, model comparison, and serialized artifact inference.
"""

from __future__ import annotations

import json
import unittest
from datetime import datetime, timezone
from pathlib import Path

from data_loader import load_dataset
from features import (
    CATEGORY_CODES,
    FEATURE_COLUMNS,
    build_feature_row,
    build_supervised_rows,
    compute_temporal_features,
    parse_utc_iso,
)
from train_and_evaluate import predict_from_serialized, train_and_export


class TestTrafficPulseMlPipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.repo_root = Path(__file__).resolve().parent.parent
        cls.records, cls.summary = load_dataset(cls.repo_root, prefer_supabase=False)

    def test_synthetic_dataset_totals_and_provenance(self) -> None:
        self.assertEqual(self.summary["junction_count"], 10)
        self.assertEqual(self.summary["observation_count"], 960)
        self.assertEqual(self.summary["vehicle_count_records"], 6720)
        self.assertEqual(self.summary["turning_movement_records"], 2880)
        self.assertEqual(self.summary["total_vehicles"], 376099)
        self.assertEqual(self.summary["total_pcu"], 387167.65)
        self.assertTrue(all(r["is_simulated"] is True for r in self.records))

    def test_feature_engineering_no_future_leakage(self) -> None:
        supervised = build_supervised_rows(self.records, min_history_steps=4)
        self.assertEqual(len(supervised), 920)
        self.assertEqual(len(FEATURE_COLUMNS), 32)
        for row in supervised:
            self.assertEqual(set(row["features"].keys()), set(FEATURE_COLUMNS))
            self.assertGreaterEqual(row["target_total_vehicles"], 0.0)
            self.assertEqual(set(row["target_categories"].keys()), set(CATEGORY_CODES))

        # Verify weekend indicator in IST (Saturday 2026-12-19 vs Thursday 2026-12-17)
        sat_dt = datetime(2026, 12, 19, 4, 0, tzinfo=timezone.utc)
        thu_dt = datetime(2026, 12, 17, 4, 0, tzinfo=timezone.utc)
        self.assertEqual(compute_temporal_features(sat_dt)["is_weekend"], 1.0)
        self.assertEqual(compute_temporal_features(thu_dt)["is_weekend"], 0.0)

        # Verify empty prior history raises explicitly
        with self.assertRaises(ValueError):
            build_feature_row(thu_dt, self.records[0], [])

        # Verify strictly chronological ordering per junction
        by_junction: dict[str, list[str]] = {}
        for row in supervised:
            by_junction.setdefault(row["junction_code"], []).append(row["interval_start"])
        for j_code, starts in by_junction.items():
            parsed = [parse_utc_iso(s) for s in starts]
            self.assertEqual(parsed, sorted(parsed), f"Unsorted intervals for {j_code}")

    def test_training_evaluation_and_artifact_export(self) -> None:
        report = train_and_export(self.repo_root)
        self.assertEqual(report["modelName"], "traffic_ml_model_v1")
        self.assertTrue(report["isSimulationData"])
        split = report["splitStrategy"]
        self.assertEqual(split["method"], "expanding_window_walk_forward_chronological_cv")
        self.assertEqual(split["totalFolds"], 5)
        self.assertEqual(split["validFoldsEvaluated"], 3)
        self.assertEqual(split["excludedFolds"], ["fold_1_morning_peak", "fold_4_night_onset"])
        self.assertEqual(split["trainSampleCount"], 740)
        self.assertEqual(split["testSampleCount"], 200)

        # Ensure every fold's training window strictly precedes its validation window
        self.assertEqual(len(report["walkForwardFolds"]), 5)
        for fold in report["walkForwardFolds"]:
            train_end = parse_utc_iso(fold["trainWindow"]["end"])
            val_start = parse_utc_iso(fold["valWindow"]["start"])
            self.assertLessEqual(train_end, val_start)
            for model_key in (
                "weighted_diurnal_trend_v1",
                "ridge_regression",
                "random_forest_regressor",
                "extra_trees_regressor",
                "gradient_boosting_regressor",
            ):
                self.assertIn(model_key, fold["metrics"])
                self.assertIsNotNone(fold["metrics"][model_key]["mae"])

        # Selected ML model must beat weighted_diurnal_trend_v1 on 15m and 30m valid-fold averages
        ms = report["multiStepHorizonComparison"]
        self.assertLess(ms["15m"]["mlModel"]["mae"], ms["15m"]["statisticalBaseline"]["mae"])
        self.assertLess(ms["30m"]["mlModel"]["mae"], ms["30m"]["statisticalBaseline"]["mae"])

        artifact_path = self.repo_root / "backend" / "src" / "ai" / "artifacts" / "traffic_ml_model_v1.json"
        self.assertTrue(artifact_path.exists())
        artifact = json.loads(artifact_path.read_text(encoding="utf-8"))
        self.assertEqual(artifact["featureNames"], FEATURE_COLUMNS)
        self.assertEqual(artifact["targetMode"], "delta_from_wavg_8")
        self.assertLess(report["serializationParityMaxDiff"], 1e-3)

        # Smoke test serialized prediction
        sample_vec = [0.0] * len(FEATURE_COLUMNS)
        lag_1_idx = FEATURE_COLUMNS.index("lag_1_vehicles")
        wavg_8_idx = FEATURE_COLUMNS.index("wavg_8_vehicles")
        sample_vec[lag_1_idx] = 250.0
        sample_vec[wavg_8_idx] = 245.0
        pred = predict_from_serialized(
            artifact["model"],
            sample_vec,
            target_mode=artifact.get("targetMode", "direct"),
            lag_1_index=lag_1_idx,
            wavg_8_index=wavg_8_idx,
        )
        self.assertGreaterEqual(pred, 0.0)


if __name__ == "__main__":
    unittest.main()
