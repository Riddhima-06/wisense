"""Unsupervised CSI Anomaly Detection (distinct from classifier confidence gating).

Uses IsolationForest fitted strictly on the training fold's CSI feature distribution.
"""

from dataclasses import dataclass
from typing import Optional

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler


@dataclass
class AnomalyResult:
    anomaly_score: float  # Higher = more in-distribution; negative = outside training manifold
    is_anomaly: bool
    explanation: str


class CSIAnomalyDetector:
    """Unsupervised novelty / anomaly detector fitted ONLY on training features."""

    def __init__(self, contamination: float = 0.05, random_seed: int = 42):
        self.contamination = contamination
        self.random_seed = random_seed
        self.scaler = StandardScaler()
        self.detector: Optional[IsolationForest] = None
        self.fitted = False

    def fit(self, x_train_features: np.ndarray) -> "CSIAnomalyDetector":
        xs = self.scaler.fit_transform(x_train_features)
        self.detector = IsolationForest(
            n_estimators=100,
            contamination=self.contamination,
            random_state=self.random_seed,
        )
        self.detector.fit(xs)
        self.fitted = True
        return self

    def score_one(self, feature_vec: np.ndarray, threshold: float = 0.0) -> AnomalyResult:
        if not self.fitted or self.detector is None:
            return AnomalyResult(
                anomaly_score=0.0,
                is_anomaly=False,
                explanation="Anomaly detector not fitted for this model.",
            )
        xs = self.scaler.transform(feature_vec.reshape(1, -1))
        score = float(self.detector.decision_function(xs)[0])
        is_anom = score < float(threshold)
        if is_anom:
            explanation = (
                f"IsolationForest score ({score:.3f}) fell below anomaly threshold ({threshold:.3f}), "
                "indicating this CSI feature pattern lies outside the training data distribution "
                "(independent of classifier softmax confidence)."
            )
        else:
            explanation = (
                f"IsolationForest score ({score:.3f}) is within the expected training feature manifold "
                f"(threshold {threshold:.3f})."
            )
        return AnomalyResult(
            anomaly_score=round(score, 5),
            is_anomaly=is_anom,
            explanation=explanation,
        )
