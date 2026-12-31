"""Classification evaluation metrics for Wi-Fi CSI human activity recognition."""

from typing import Any, Optional

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
    precision_score,
    recall_score,
    roc_auc_score,
)


def evaluate_predictions(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_proba: Optional[np.ndarray],
    classes: list[str],
    inference_latency_ms: float,
    split_strategy: str,
    train_samples: int,
    test_samples: int,
) -> dict[str, Any]:
    label_indices = list(range(len(classes)))
    acc = float(accuracy_score(y_true, y_pred))
    prec_macro = float(precision_score(y_true, y_pred, average="macro", zero_division=0))
    rec_macro = float(recall_score(y_true, y_pred, average="macro", zero_division=0))
    f1_macro = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
    f1_weighted = float(f1_score(y_true, y_pred, average="weighted", zero_division=0))

    cm = confusion_matrix(y_true, y_pred, labels=label_indices).tolist()
    p_cls, r_cls, f_cls, s_cls = precision_recall_fscore_support(
        y_true, y_pred, labels=label_indices, zero_division=0
    )
    per_class = {
        classes[i]: {
            "precision": round(float(p_cls[i]), 5),
            "recall": round(float(r_cls[i]), 5),
            "f1": round(float(f_cls[i]), 5),
            "support": int(s_cls[i]),
        }
        for i in range(len(classes))
    }

    # ROC-AUC only when mathematically appropriate (all classes present or binary)
    roc_auc: Optional[float] = None
    roc_note = "Computed macro One-vs-Rest ROC-AUC from predicted class probabilities."
    if y_proba is not None and len(np.unique(y_true)) >= 2:
        try:
            if len(classes) == 2:
                roc_auc = round(float(roc_auc_score(y_true, y_proba[:, 1])), 5)
                roc_note = "Computed binary ROC-AUC."
            elif len(np.unique(y_true)) == len(classes):
                roc_auc = round(
                    float(roc_auc_score(y_true, y_proba, multi_class="ovr", average="macro")),
                    5,
                )
            else:
                roc_note = (
                    "ROC-AUC omitted: not all training classes appeared in the held-out test fold."
                )
        except Exception as exc:
            roc_note = f"ROC-AUC unavailable for this split: {exc}"
    else:
        roc_note = "ROC-AUC unavailable: requires >=2 classes in test fold and probability outputs."

    if split_strategy == "subject_independent":
        eval_warning = (
            "Evaluated with subject-independent GroupShuffleSplit: test subjects were held out "
            "completely from training and scaler fitting."
        )
    else:
        eval_warning = (
            "Evaluated with stratified random split (subject IDs unavailable or insufficient for "
            "group hold-out). Ordinary random splits do NOT demonstrate cross-subject generalisation."
        )

    return {
        "accuracy": round(acc, 5),
        "precision_macro": round(prec_macro, 5),
        "recall_macro": round(rec_macro, 5),
        "f1_macro": round(f1_macro, 5),
        "f1_weighted": round(f1_weighted, 5),
        "roc_auc_ovr": roc_auc,
        "roc_auc_note": roc_note,
        "inference_latency_ms": round(float(inference_latency_ms), 4),
        "confusion_matrix": cm,
        "classes": classes,
        "per_class": per_class,
        "split_strategy": split_strategy,
        "evaluation_warning": eval_warning,
        "train_samples": int(train_samples),
        "test_samples": int(test_samples),
    }
