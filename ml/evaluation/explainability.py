"""Model explainability using feature importance, permutation importance,
input-gradient saliency, and SHAP (where compatible), paired with explicit limitations.
"""

from typing import Any

import numpy as np
from sklearn.inspection import permutation_importance

COMMON_LIMITATIONS = [
    "Post-hoc feature attributions measure correlation with model outputs, not physical RF causality.",
    "Highly correlated CSI subcarrier features can split importance across redundant dimensions.",
    "Explanations reflect behavior on the evaluated dataset distribution and may shift in new rooms or TX/RX geometries.",
]


def compute_explainability(
    architecture: str,
    model_obj: Any,
    x_test: np.ndarray,
    y_test: np.ndarray,
    feature_names: list[str],
    random_seed: int = 42,
) -> dict[str, Any]:
    """Compute feature importance / SHAP attributions appropriate for the trained architecture."""
    if architecture == "random_forest":
        clf = model_obj.named_steps["classifier"]
        scaler = model_obj.named_steps["scaler"]
        importances = np.asarray(clf.feature_importances_, dtype=np.float64)

        shap_vals_mean = None
        method = "Random Forest Gini Importance + SHAP TreeExplainer"
        try:
            import shap

            x_scaled = scaler.transform(x_test[: min(40, len(x_test))])
            explainer = shap.TreeExplainer(clf)
            raw_shap = explainer.shap_values(x_scaled)
            if isinstance(raw_shap, list):
                stacked = np.stack([np.abs(s) for s in raw_shap], axis=0)
                shap_vals_mean = stacked.mean(axis=(0, 1))
            else:
                arr = np.abs(np.asarray(raw_shap))
                # Could be (N, F, C) or (N, F)
                if arr.ndim == 3:
                    shap_vals_mean = arr.mean(axis=(0, 2))
                else:
                    shap_vals_mean = arr.mean(axis=0)
        except Exception:
            method = "Random Forest Gini Feature Importance (SHAP fallback)"

        order = np.argsort(importances)[::-1][:15]
        feats = []
        for idx in order:
            feats.append(
                {
                    "feature": feature_names[int(idx)],
                    "importance": round(float(importances[int(idx)]), 6),
                    "shap_mean_abs": (
                        round(float(shap_vals_mean[int(idx)]), 6)
                        if shap_vals_mean is not None
                        else None
                    ),
                }
            )
        return {
            "method": method,
            "available": True,
            "features": feats,
            "limitations": COMMON_LIMITATIONS
            + [
                "Tree impurity importance can favor continuous high-cardinality features; compare alongside SHAP values."
            ],
            "note": "Computed on held-out test samples using TreeExplainer and Gini impurity reduction.",
        }

    if architecture in ("svm", "knn"):
        # Permutation importance on held-out test data
        n_eval = min(len(x_test), 80)
        perm = permutation_importance(
            model_obj,
            x_test[:n_eval],
            y_test[:n_eval],
            n_repeats=5,
            random_state=random_seed,
            scoring="f1_macro",
        )
        imp = np.maximum(0.0, perm.importances_mean)
        order = np.argsort(imp)[::-1][:15]
        feats = [
            {
                "feature": feature_names[int(idx)],
                "importance": round(float(imp[int(idx)]), 6),
                "shap_mean_abs": None,
            }
            for idx in order
        ]
        return {
            "method": f"Held-Out Permutation Importance ({architecture.upper()})",
            "available": True,
            "features": feats,
            "limitations": COMMON_LIMITATIONS
            + [
                "KernelSHAP on RBF-SVM/KNN is computationally expensive on high-dimensional feature spaces; "
                "permutation importance on held-out folds is reported instead and can underestimate correlated features."
            ],
            "note": "Measures macro-F1 drop when each feature is randomly permuted on the held-out test set.",
        }

    # Deep learning (1D CNN, LSTM, CNN-LSTM): Input-gradient subcarrier saliency
    try:
        import torch

        model_obj.eval()
        n_eval = min(len(x_test), 32)
        tx = torch.tensor(x_test[:n_eval], dtype=torch.float32, requires_grad=True)
        logits = model_obj(tx)
        top_scores = logits.max(dim=1).values.sum()
        model_obj.zero_grad()
        top_scores.backward()
        grad = tx.grad.detach().abs().cpu().numpy()  # (N, T, S)
        sc_sal = grad.mean(axis=(0, 1))
        total = float(sc_sal.sum()) + 1e-12
        sc_norm = sc_sal / total
        order = np.argsort(sc_norm)[::-1][:15]
        feats = [
            {
                "feature": f"subcarrier_{int(idx)}",
                "importance": round(float(sc_norm[int(idx)]), 6),
                "shap_mean_abs": None,
            }
            for idx in order
        ]
        return {
            "method": f"Input-Gradient Subcarrier Saliency ({architecture.upper()})",
            "available": True,
            "features": feats,
            "limitations": COMMON_LIMITATIONS
            + [
                "Gradient saliency captures local linear sensitivity of the neural network to subcarrier amplitudes "
                "and is not equivalent to Shapley values; deep sequence representations depend on temporal context."
            ],
            "note": "Mean absolute gradient magnitude aggregated across time steps for each OFDM subcarrier.",
        }
    except Exception as exc:
        return {
            "method": "Unavailable",
            "available": False,
            "features": [],
            "limitations": COMMON_LIMITATIONS,
            "note": f"Explainability could not be computed: {exc}",
        }
