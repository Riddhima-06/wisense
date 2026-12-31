"""Traditional ML classifiers for CSI activity recognition (SVM, Random Forest, KNN)."""

from typing import Any

from sklearn.ensemble import RandomForestClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC


TRADITIONAL_ARCHITECTURES = {"svm", "random_forest", "knn"}


def build_traditional_model(
    architecture: str,
    hyperparameters: dict[str, Any],
    random_seed: int = 42,
) -> Pipeline:
    """Construct a scikit-learn Pipeline with StandardScaler fitted strictly on training folds."""
    hp = hyperparameters or {}
    if architecture == "svm":
        clf = SVC(
            C=float(hp.get("C", 1.0)),
            kernel=str(hp.get("kernel", "rbf")),
            gamma=hp.get("gamma", "scale"),
            probability=True,
            random_state=random_seed,
        )
    elif architecture == "random_forest":
        max_depth = hp.get("max_depth", None)
        if max_depth in ("", "none", None, 0):
            max_depth = None
        else:
            max_depth = int(max_depth)
        clf = RandomForestClassifier(
            n_estimators=int(hp.get("n_estimators", 120)),
            max_depth=max_depth,
            min_samples_split=int(hp.get("min_samples_split", 2)),
            random_state=random_seed,
            n_jobs=-1,
        )
    elif architecture == "knn":
        clf = KNeighborsClassifier(
            n_neighbors=max(1, int(hp.get("n_neighbors", 5))),
            weights=str(hp.get("weights", "distance")),
            metric=str(hp.get("metric", "euclidean")),
        )
    else:
        raise ValueError(f"Unsupported traditional architecture: {architecture}")

    return Pipeline([("scaler", StandardScaler()), ("classifier", clf)])
