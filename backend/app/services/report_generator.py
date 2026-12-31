"""CSV and PDF research experiment / model analytics report generators."""

import csv
import io
from datetime import datetime, timezone
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_models_csv(models: list[dict[str, Any]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "model_id",
            "name",
            "version",
            "architecture",
            "category",
            "dataset_name",
            "split_strategy",
            "accuracy",
            "precision_macro",
            "recall_macro",
            "f1_macro",
            "f1_weighted",
            "roc_auc_ovr",
            "inference_latency_ms",
            "model_size_bytes",
            "completed_at",
        ]
    )
    for m in models:
        met = m.get("metrics") or {}
        writer.writerow(
            [
                m.get("id", ""),
                m.get("name", ""),
                m.get("version", ""),
                m.get("architecture", ""),
                m.get("category", ""),
                m.get("dataset_name", ""),
                m.get("split_strategy", ""),
                met.get("accuracy", ""),
                met.get("precision_macro", ""),
                met.get("recall_macro", ""),
                met.get("f1_macro", ""),
                met.get("f1_weighted", ""),
                met.get("roc_auc_ovr", ""),
                met.get("inference_latency_ms", ""),
                m.get("model_size_bytes", 0),
                m.get("completed_at", ""),
            ]
        )
    return buf.getvalue()


def generate_experiment_pdf(
    title: str,
    subtitle: str,
    metadata: list[tuple[str, str]],
    metrics: dict[str, Any],
    notes: str | None = None,
) -> bytes:
    """Build a clean, publication-ready PDF report for an experiment or model evaluation."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "WiSenseTitle",
        parent=styles["Heading1"],
        textColor=colors.HexColor("#0F172A"),
        fontSize=18,
        spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        "WiSenseSub",
        parent=styles["Normal"],
        textColor=colors.HexColor("#475569"),
        fontSize=10,
        spaceAfter=14,
    )
    h2_style = ParagraphStyle(
        "WiSenseH2",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#1E3A8A"),
        fontSize=12,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "WiSenseBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=14,
        textColor=colors.HexColor("#1E293B"),
    )

    story = [
        Paragraph(f"WiSense Research Report — {title}", title_style),
        Paragraph(
            f"{subtitle} | Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            sub_style,
        ),
    ]

    # Metadata table
    story.append(Paragraph("Experiment Configuration & Metadata", h2_style))
    meta_rows = [["Field", "Value"]] + [[k, str(v)] for k, v in metadata]
    t_meta = Table(meta_rows, colWidths=[5.2 * cm, 11.8 * cm])
    t_meta.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(t_meta)
    story.append(Spacer(1, 0.4 * cm))

    # Evaluation metrics
    if metrics:
        story.append(Paragraph("Evaluation Metrics", h2_style))
        metric_rows = [
            ["Metric", "Value"],
            ["Accuracy", f"{metrics.get('accuracy', 0.0) * 100:.2f}%"],
            ["Macro Precision", f"{metrics.get('precision_macro', 0.0) * 100:.2f}%"],
            ["Macro Recall", f"{metrics.get('recall_macro', 0.0) * 100:.2f}%"],
            ["Macro F1-Score", f"{metrics.get('f1_macro', 0.0) * 100:.2f}%"],
            ["Weighted F1-Score", f"{metrics.get('f1_weighted', 0.0) * 100:.2f}%"],
            [
                "ROC-AUC (OvR)",
                f"{metrics['roc_auc_ovr']:.4f}" if metrics.get("roc_auc_ovr") is not None else "N/A",
            ],
            ["Inference Latency", f"{metrics.get('inference_latency_ms', 0.0):.3f} ms / window"],
            ["Split Strategy", str(metrics.get("split_strategy", "unknown"))],
            ["Train / Test Samples", f"{metrics.get('train_samples', 0)} / {metrics.get('test_samples', 0)}"],
        ]
        t_met = Table(metric_rows, colWidths=[6 * cm, 11 * cm])
        t_met.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E3A8A")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(t_met)

        if metrics.get("evaluation_warning"):
            story.append(Spacer(1, 0.3 * cm))
            story.append(Paragraph(f"<b>Methodology Note:</b> {metrics['evaluation_warning']}", body_style))

        # Per-class metrics
        per_cls = metrics.get("per_class") or {}
        if per_cls:
            story.append(Paragraph("Per-Class Performance", h2_style))
            cls_rows = [["Activity Class", "Precision", "Recall", "F1-Score", "Support"]]
            for cls_name, vals in per_cls.items():
                cls_rows.append(
                    [
                        cls_name,
                        f"{vals.get('precision', 0) * 100:.1f}%",
                        f"{vals.get('recall', 0) * 100:.1f}%",
                        f"{vals.get('f1', 0) * 100:.1f}%",
                        str(vals.get("support", 0)),
                    ]
                )
            t_cls = Table(cls_rows, colWidths=[4.5 * cm, 3.1 * cm, 3.1 * cm, 3.1 * cm, 3.2 * cm])
            t_cls.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0E7490")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                        ("PADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.append(t_cls)

    if notes:
        story.append(Paragraph("Researcher Notes", h2_style))
        story.append(Paragraph(notes, body_style))

    story.append(Spacer(1, 0.5 * cm))
    story.append(
        Paragraph(
            "Disclaimer: WiSense is an experimental wireless sensing research platform. "
            "Predictions (including experimental fall classifications) are not certified for medical or safety-critical use.",
            ParagraphStyle("Footer", parent=body_style, fontSize=8, textColor=colors.HexColor("#64748B")),
        )
    )

    doc.build(story)
    return buf.getvalue()
