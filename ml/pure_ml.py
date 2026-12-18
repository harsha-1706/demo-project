"""Pure-Python ML algorithms (Ridge Regression, CART Decision Tree, Random Forest,
Extra Trees, and Gradient Boosting Regressor) using only the Python standard library.

Provides exact tree/linear model training and scikit-learn-compatible JSON tree
serialization without requiring native .pyd/.dll extensions (useful on systems
with strict Windows Application Control policies).
"""

from __future__ import annotations

import math
import random
from typing import Any


class PureStandardScaler:
    def __init__(self) -> None:
        self.mean_: list[float] = []
        self.scale_: list[float] = []

    def fit(self, X: list[list[float]]) -> "PureStandardScaler":
        n = len(X)
        d = len(X[0])
        self.mean_ = [sum(row[j] for row in X) / n for j in range(d)]
        self.scale_ = []
        for j in range(d):
            m = self.mean_[j]
            var = sum((row[j] - m) ** 2 for row in X) / n
            sd = math.sqrt(var)
            self.scale_.append(sd if sd > 1e-12 else 1.0)
        return self

    def transform(self, X: list[list[float]]) -> list[list[float]]:
        return [
            [(row[j] - self.mean_[j]) / self.scale_[j] for j in range(len(row))]
            for row in X
        ]

    def fit_transform(self, X: list[list[float]]) -> list[list[float]]:
        return self.fit(X).transform(X)


def _solve_linear_system(A: list[list[float]], b: list[float]) -> list[float]:
    """Solves Ax = b via Gaussian elimination with partial pivoting."""
    n = len(b)
    M = [A[i][:] + [b[i]] for i in range(n)]
    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(M[r][col]))
        M[col], M[pivot_row] = M[pivot_row], M[col]
        pivot = M[col][col]
        if abs(pivot) < 1e-12:
            continue
        for j in range(col, n + 1):
            M[col][j] /= pivot
        for r in range(n):
            if r == col:
                continue
            factor = M[r][col]
            if factor != 0.0:
                for j in range(col, n + 1):
                    M[r][j] -= factor * M[col][j]
    return [M[i][n] for i in range(n)]


class PureRidgeRegressor:
    def __init__(self, alpha: float = 10.0) -> None:
        self.alpha = alpha
        self.coef_: list[float] = []
        self.intercept_: float = 0.0

    def fit(self, X: list[list[float]], y: list[float]) -> "PureRidgeRegressor":
        n = len(X)
        d = len(X[0])
        y_mean = sum(y) / n
        y_centered = [yi - y_mean for yi in y]

        xtx = [[0.0] * d for _ in range(d)]
        xty = [0.0] * d
        for row, yc in zip(X, y_centered):
            for i in range(d):
                xi = row[i]
                xty[i] += xi * yc
                for j in range(i, d):
                    xtx[i][j] += xi * row[j]

        for i in range(d):
            xtx[i][i] += self.alpha
            for j in range(i):
                xtx[i][j] = xtx[j][i]

        self.coef_ = _solve_linear_system(xtx, xty)
        # Compute intercept in case X isn't exactly zero-mean
        x_means = [sum(row[j] for row in X) / n for j in range(d)]
        self.intercept_ = y_mean - sum(w * m for w, m in zip(self.coef_, x_means))
        return self

    def predict(self, X: list[list[float]]) -> list[float]:
        return [
            self.intercept_ + sum(w * x for w, x in zip(self.coef_, row))
            for row in X
        ]


class PureDecisionTreeRegressor:
    """CART regression tree using exact MSE variance-reduction splits."""

    def __init__(
        self,
        max_depth: int = 6,
        min_samples_leaf: int = 4,
        max_features: float | None = None,
        rng: random.Random | None = None,
    ) -> None:
        self.max_depth = max_depth
        self.min_samples_leaf = min_samples_leaf
        self.max_features = max_features
        self.rng = rng or random.Random(42)
        self.children_left: list[int] = []
        self.children_right: list[int] = []
        self.feature: list[int] = []
        self.threshold: list[float] = []
        self.value: list[float] = []

    def fit(self, X: list[list[float]], y: list[float]) -> "PureDecisionTreeRegressor":
        self.children_left = []
        self.children_right = []
        self.feature = []
        self.threshold = []
        self.value = []
        indices = list(range(len(X)))
        self._build_node(X, y, indices, depth=0)
        return self

    def _add_node(self, left: int, right: int, feat: int, thresh: float, val: float) -> int:
        node_id = len(self.value)
        self.children_left.append(left)
        self.children_right.append(right)
        self.feature.append(feat)
        self.threshold.append(thresh)
        self.value.append(val)
        return node_id

    def _build_node(
        self,
        X: list[list[float]],
        y: list[float],
        indices: list[int],
        depth: int,
    ) -> int:
        n = len(indices)
        node_mean = sum(y[i] for i in indices) / n
        if depth >= self.max_depth or n < 2 * self.min_samples_leaf:
            return self._add_node(-1, -1, -2, -2.0, node_mean)

        total_sum = sum(y[i] for i in indices)
        total_sq = sum(y[i] * y[i] for i in indices)
        parent_sse = total_sq - (total_sum * total_sum) / n
        if parent_sse <= 1e-9:
            return self._add_node(-1, -1, -2, -2.0, node_mean)

        d = len(X[0])
        if self.max_features is not None and self.max_features < 1.0:
            k = max(1, int(round(d * self.max_features)))
            feat_candidates = self.rng.sample(range(d), k)
        else:
            feat_candidates = list(range(d))

        best_sse = parent_sse
        best_feat = -1
        best_thresh = 0.0
        best_left: list[int] = []
        best_right: list[int] = []

        for f in feat_candidates:
            sorted_idx = sorted(indices, key=lambda idx: X[idx][f])
            left_sum = 0.0
            left_sq = 0.0
            for pos in range(n - 1):
                idx = sorted_idx[pos]
                yv = y[idx]
                left_sum += yv
                left_sq += yv * yv

                n_left = pos + 1
                n_right = n - n_left
                if n_left < self.min_samples_leaf or n_right < self.min_samples_leaf:
                    continue

                x_cur = X[idx][f]
                x_next = X[sorted_idx[pos + 1]][f]
                if x_next - x_cur <= 1e-12:
                    continue

                right_sum = total_sum - left_sum
                right_sq = total_sq - left_sq
                sse = (left_sq - (left_sum * left_sum) / n_left) + (
                    right_sq - (right_sum * right_sum) / n_right
                )
                if sse < best_sse - 1e-9:
                    best_sse = sse
                    best_feat = f
                    best_thresh = 0.5 * (x_cur + x_next)
                    best_left = sorted_idx[:n_left]
                    best_right = sorted_idx[n_left:]

        if best_feat == -1:
            return self._add_node(-1, -1, -2, -2.0, node_mean)

        node_id = self._add_node(-1, -1, best_feat, best_thresh, node_mean)
        left_id = self._build_node(X, y, best_left, depth + 1)
        right_id = self._build_node(X, y, best_right, depth + 1)
        self.children_left[node_id] = left_id
        self.children_right[node_id] = right_id
        return node_id

    def export_dict(self) -> dict[str, Any]:
        return {
            "childrenLeft": self.children_left,
            "childrenRight": self.children_right,
            "feature": self.feature,
            "threshold": [round(float(v), 6) for v in self.threshold],
            "value": [round(float(v), 6) for v in self.value],
        }

    def predict_one(self, row: list[float]) -> float:
        node = 0
        while self.children_left[node] != -1:
            if row[self.feature[node]] <= self.threshold[node]:
                node = self.children_left[node]
            else:
                node = self.children_right[node]
        return self.value[node]

    def predict(self, X: list[list[float]]) -> list[float]:
        return [self.predict_one(row) for row in X]


class PureRandomForestRegressor:
    def __init__(
        self,
        n_estimators: int = 40,
        max_depth: int = 8,
        min_samples_leaf: int = 4,
        max_features: float = 0.65,
        random_state: int = 42,
    ) -> None:
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.min_samples_leaf = min_samples_leaf
        self.max_features = max_features
        self.random_state = random_state
        self.estimators_: list[PureDecisionTreeRegressor] = []
        self.feature_importances_: list[float] = []

    def fit(self, X: list[list[float]], y: list[float]) -> "PureRandomForestRegressor":
        rng = random.Random(self.random_state)
        n = len(X)
        d = len(X[0])
        self.estimators_ = []
        split_counts = [0] * d

        for _ in range(self.n_estimators):
            sample_idx = [rng.randrange(n) for _ in range(n)]
            X_boot = [X[i] for i in sample_idx]
            y_boot = [y[i] for i in sample_idx]
            tree = PureDecisionTreeRegressor(
                max_depth=self.max_depth,
                min_samples_leaf=self.min_samples_leaf,
                max_features=self.max_features,
                rng=rng,
            ).fit(X_boot, y_boot)
            self.estimators_.append(tree)
            for f in tree.feature:
                if f >= 0:
                    split_counts[f] += 1

        total_splits = max(1, sum(split_counts))
        self.feature_importances_ = [c / total_splits for c in split_counts]
        return self

    def predict(self, X: list[list[float]]) -> list[float]:
        preds = [0.0] * len(X)
        for tree in self.estimators_:
            for i, val in enumerate(tree.predict(X)):
                preds[i] += val
        return [v / len(self.estimators_) for v in preds]


class PureExtraTreesRegressor:
    """Extremely Randomized Trees regressor using exact MSE variance-reduction
    over randomized candidate thresholds per sampled feature."""

    def __init__(
        self,
        n_estimators: int = 60,
        max_depth: int = 5,
        min_samples_leaf: int = 6,
        max_features: float = 0.7,
        n_random_thresholds: int = 5,
        random_state: int = 42,
    ) -> None:
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.min_samples_leaf = min_samples_leaf
        self.max_features = max_features
        self.n_random_thresholds = n_random_thresholds
        self.random_state = random_state
        self.estimators_: list[PureDecisionTreeRegressor] = []
        self.feature_importances_: list[float] = []

    def _build_et_node(
        self,
        tree: PureDecisionTreeRegressor,
        X: list[list[float]],
        y: list[float],
        indices: list[int],
        depth: int,
        rng: random.Random,
    ) -> int:
        n = len(indices)
        node_mean = sum(y[i] for i in indices) / n
        if depth >= self.max_depth or n < 2 * self.min_samples_leaf:
            return tree._add_node(-1, -1, -2, -2.0, node_mean)

        total_sum = sum(y[i] for i in indices)
        total_sq = sum(y[i] * y[i] for i in indices)
        parent_sse = total_sq - (total_sum * total_sum) / n
        if parent_sse <= 1e-9:
            return tree._add_node(-1, -1, -2, -2.0, node_mean)

        d = len(X[0])
        if self.max_features is not None and self.max_features < 1.0:
            k = max(1, int(round(d * self.max_features)))
            feat_candidates = rng.sample(range(d), k)
        else:
            feat_candidates = list(range(d))

        best_sse = parent_sse
        best_feat = -1
        best_thresh = 0.0
        best_left: list[int] = []
        best_right: list[int] = []

        for f in feat_candidates:
            f_vals = [X[i][f] for i in indices]
            vmin = min(f_vals)
            vmax = max(f_vals)
            if vmax - vmin <= 1e-12:
                continue
            for _ in range(self.n_random_thresholds):
                thresh = rng.uniform(vmin, vmax)
                left_idx = [i for i in indices if X[i][f] <= thresh]
                right_idx = [i for i in indices if X[i][f] > thresh]
                n_left = len(left_idx)
                n_right = len(right_idx)
                if n_left < self.min_samples_leaf or n_right < self.min_samples_leaf:
                    continue
                left_sum = sum(y[i] for i in left_idx)
                left_sq = sum(y[i] * y[i] for i in left_idx)
                right_sum = total_sum - left_sum
                right_sq = total_sq - left_sq
                sse = (left_sq - (left_sum * left_sum) / n_left) + (
                    right_sq - (right_sum * right_sum) / n_right
                )
                if sse < best_sse - 1e-9:
                    best_sse = sse
                    best_feat = f
                    best_thresh = thresh
                    best_left = left_idx
                    best_right = right_idx

        if best_feat == -1:
            return tree._add_node(-1, -1, -2, -2.0, node_mean)

        node_id = tree._add_node(-1, -1, best_feat, best_thresh, node_mean)
        left_id = self._build_et_node(tree, X, y, best_left, depth + 1, rng)
        right_id = self._build_et_node(tree, X, y, best_right, depth + 1, rng)
        tree.children_left[node_id] = left_id
        tree.children_right[node_id] = right_id
        return node_id

    def fit(self, X: list[list[float]], y: list[float]) -> "PureExtraTreesRegressor":
        rng = random.Random(self.random_state)
        n = len(X)
        d = len(X[0])
        self.estimators_ = []
        split_counts = [0] * d
        indices = list(range(n))

        for _ in range(self.n_estimators):
            tree = PureDecisionTreeRegressor(
                max_depth=self.max_depth,
                min_samples_leaf=self.min_samples_leaf,
                max_features=self.max_features,
                rng=rng,
            )
            tree.children_left = []
            tree.children_right = []
            tree.feature = []
            tree.threshold = []
            tree.value = []
            self._build_et_node(tree, X, y, indices, depth=0, rng=rng)
            self.estimators_.append(tree)
            for f in tree.feature:
                if f >= 0:
                    split_counts[f] += 1

        total_splits = max(1, sum(split_counts))
        self.feature_importances_ = [c / total_splits for c in split_counts]
        return self

    def predict(self, X: list[list[float]]) -> list[float]:
        preds = [0.0] * len(X)
        for tree in self.estimators_:
            for i, val in enumerate(tree.predict(X)):
                preds[i] += val
        return [v / len(self.estimators_) for v in preds]


class PureGradientBoostingRegressor:
    def __init__(
        self,
        n_estimators: int = 60,
        max_depth: int = 4,
        learning_rate: float = 0.08,
        min_samples_leaf: int = 4,
        subsample: float = 0.9,
        random_state: int = 42,
    ) -> None:
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.learning_rate = learning_rate
        self.min_samples_leaf = min_samples_leaf
        self.subsample = subsample
        self.random_state = random_state
        self.init_prediction_: float = 0.0
        self.estimators_: list[PureDecisionTreeRegressor] = []
        self.feature_importances_: list[float] = []

    def fit(self, X: list[list[float]], y: list[float]) -> "PureGradientBoostingRegressor":
        rng = random.Random(self.random_state)
        n = len(X)
        d = len(X[0])
        self.init_prediction_ = sum(y) / n
        current_preds = [self.init_prediction_] * n
        self.estimators_ = []
        split_counts = [0] * d
        sub_n = max(1, int(round(n * self.subsample)))

        for _ in range(self.n_estimators):
            residuals = [y[i] - current_preds[i] for i in range(n)]
            if sub_n < n:
                sub_idx = rng.sample(range(n), sub_n)
                X_sub = [X[i] for i in sub_idx]
                r_sub = [residuals[i] for i in sub_idx]
            else:
                X_sub = X
                r_sub = residuals

            tree = PureDecisionTreeRegressor(
                max_depth=self.max_depth,
                min_samples_leaf=self.min_samples_leaf,
                max_features=None,
                rng=rng,
            ).fit(X_sub, r_sub)
            self.estimators_.append(tree)

            for f in tree.feature:
                if f >= 0:
                    split_counts[f] += 1

            step_preds = tree.predict(X)
            for i in range(n):
                current_preds[i] += self.learning_rate * step_preds[i]

        total_splits = max(1, sum(split_counts))
        self.feature_importances_ = [c / total_splits for c in split_counts]
        return self

    def predict(self, X: list[list[float]]) -> list[float]:
        preds = [self.init_prediction_] * len(X)
        for tree in self.estimators_:
            for i, val in enumerate(tree.predict(X)):
                preds[i] += self.learning_rate * val
        return preds
