"""PyTorch Deep Learning architectures for CSI sequence classification:
1D CNN, LSTM, and CNN-LSTM.
"""

from typing import Any, Callable, Optional

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

DEEP_ARCHITECTURES = {"cnn_1d", "lstm", "cnn_lstm"}


class CSI1DCNN(nn.Module):
    def __init__(
        self,
        num_subcarriers: int,
        num_classes: int,
        hidden_channels: int = 32,
        dropout: float = 0.25,
    ):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv1d(num_subcarriers, hidden_channels, kernel_size=5, padding=2),
            nn.BatchNorm1d(hidden_channels),
            nn.ReLU(),
            nn.MaxPool1d(kernel_size=2, stride=2) if True else nn.Identity(),
            nn.Conv1d(hidden_channels, hidden_channels * 2, kernel_size=3, padding=1),
            nn.BatchNorm1d(hidden_channels * 2),
            nn.ReLU(),
            nn.AdaptiveAvgPool1d(1),
            nn.Flatten(),
            nn.Dropout(dropout),
            nn.Linear(hidden_channels * 2, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, S) -> (B, S, T)
        x = x.transpose(1, 2)
        if x.shape[-1] < 2:
            # Handle length-1 edge case safely
            x = torch.nn.functional.interpolate(x, size=2, mode="nearest")
        return self.net(x)


class CSILSTM(nn.Module):
    def __init__(
        self,
        num_subcarriers: int,
        num_classes: int,
        hidden_size: int = 64,
        num_layers: int = 2,
        dropout: float = 0.25,
    ):
        super().__init__()
        self.lstm = nn.LSTM(
            input_size=num_subcarriers,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(hidden_size, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, S)
        out, _ = self.lstm(x)
        pooled = out.mean(dim=1)
        return self.head(pooled)


class CSICNNLSTM(nn.Module):
    def __init__(
        self,
        num_subcarriers: int,
        num_classes: int,
        hidden_channels: int = 32,
        hidden_size: int = 64,
        dropout: float = 0.25,
    ):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv1d(num_subcarriers, hidden_channels, kernel_size=5, padding=2),
            nn.BatchNorm1d(hidden_channels),
            nn.ReLU(),
            nn.Conv1d(hidden_channels, hidden_channels, kernel_size=3, padding=1),
            nn.BatchNorm1d(hidden_channels),
            nn.ReLU(),
        )
        self.lstm = nn.LSTM(
            input_size=hidden_channels,
            hidden_size=hidden_size,
            num_layers=1,
            batch_first=True,
        )
        self.head = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(hidden_size, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, S) -> conv on (B, S, T) -> back to (B, T, C) -> LSTM
        c = self.conv(x.transpose(1, 2)).transpose(1, 2)
        out, _ = self.lstm(c)
        return self.head(out.mean(dim=1))


def build_deep_model(
    architecture: str,
    num_subcarriers: int,
    num_classes: int,
    hyperparameters: dict[str, Any],
) -> tuple[nn.Module, dict[str, Any]]:
    hp = hyperparameters or {}
    dropout = float(hp.get("dropout", 0.25))
    if architecture == "cnn_1d":
        hc = int(hp.get("hidden_channels", 32))
        kwargs = {
            "num_subcarriers": num_subcarriers,
            "num_classes": num_classes,
            "hidden_channels": hc,
            "dropout": dropout,
        }
        return CSI1DCNN(**kwargs), kwargs
    if architecture == "lstm":
        hs = int(hp.get("hidden_size", 64))
        nl = int(hp.get("num_layers", 2))
        kwargs = {
            "num_subcarriers": num_subcarriers,
            "num_classes": num_classes,
            "hidden_size": hs,
            "num_layers": nl,
            "dropout": dropout,
        }
        return CSILSTM(**kwargs), kwargs
    if architecture == "cnn_lstm":
        hc = int(hp.get("hidden_channels", 32))
        hs = int(hp.get("hidden_size", 64))
        kwargs = {
            "num_subcarriers": num_subcarriers,
            "num_classes": num_classes,
            "hidden_channels": hc,
            "hidden_size": hs,
            "dropout": dropout,
        }
        return CSICNNLSTM(**kwargs), kwargs
    raise ValueError(f"Unsupported deep architecture: {architecture}")


def train_pytorch_model(
    architecture: str,
    x_train: np.ndarray,
    y_train: np.ndarray,
    num_classes: int,
    hyperparameters: dict[str, Any],
    random_seed: int = 42,
    progress_cb: Optional[Callable[[float, str], None]] = None,
) -> tuple[nn.Module, dict[str, Any], list[dict[str, float]]]:
    """Train a PyTorch CSI model using an internal validation split drawn strictly
    from x_train (leaving x_test completely untouched).
    """
    torch.manual_seed(random_seed)
    np.random.seed(random_seed)

    hp = hyperparameters or {}
    epochs = max(3, min(int(hp.get("epochs", 18)), 100))
    batch_size = max(4, min(int(hp.get("batch_size", 16)), 128))
    lr = float(hp.get("learning_rate", 1e-3))

    device = torch.device("cpu")
    model, model_kwargs = build_deep_model(
        architecture=architecture,
        num_subcarriers=int(x_train.shape[2]),
        num_classes=num_classes,
        hyperparameters=hp,
    )
    model.to(device)

    # Split training fold into train_sub / val_sub (85% / 15%)
    rng = np.random.default_rng(random_seed)
    indices = rng.permutation(len(x_train))
    val_size = max(1, int(round(0.15 * len(x_train))))
    if len(x_train) - val_size < 2:
        tr_idx = indices
        va_idx = indices
    else:
        va_idx = indices[:val_size]
        tr_idx = indices[val_size:]

    tr_ds = TensorDataset(
        torch.tensor(x_train[tr_idx], dtype=torch.float32),
        torch.tensor(y_train[tr_idx], dtype=torch.long),
    )
    va_x = torch.tensor(x_train[va_idx], dtype=torch.float32).to(device)
    va_y = torch.tensor(y_train[va_idx], dtype=torch.long).to(device)

    loader = DataLoader(tr_ds, batch_size=batch_size, shuffle=True)
    optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()

    history: list[dict[str, float]] = []
    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        correct = 0
        total = 0
        for bx, by in loader:
            bx, by = bx.to(device), by.to(device)
            optimizer.zero_grad()
            logits = model(bx)
            loss = criterion(logits, by)
            loss.backward()
            optimizer.step()
            running_loss += float(loss.item()) * bx.size(0)
            preds = logits.argmax(dim=1)
            correct += int((preds == by).sum().item())
            total += int(bx.size(0))

        train_loss = running_loss / max(1, total)
        train_acc = correct / max(1, total)

        model.eval()
        with torch.no_grad():
            va_logits = model(va_x)
            val_loss = float(criterion(va_logits, va_y).item())
            val_acc = float((va_logits.argmax(dim=1) == va_y).float().mean().item())

        history.append(
            {
                "epoch": epoch,
                "train_loss": round(train_loss, 5),
                "val_loss": round(val_loss, 5),
                "train_acc": round(train_acc, 5),
                "val_acc": round(val_acc, 5),
            }
        )
        if progress_cb:
            pct = 20.0 + (epoch / epochs) * 65.0
            progress_cb(
                pct,
                f"Epoch {epoch}/{epochs} — train_loss={train_loss:.4f}, train_acc={train_acc:.3f}, val_acc={val_acc:.3f}",
            )

    model.eval()
    return model, model_kwargs, history


def predict_pytorch_proba(model: nn.Module, x: np.ndarray) -> np.ndarray:
    model.eval()
    with torch.no_grad():
        tx = torch.tensor(x, dtype=torch.float32)
        logits = model(tx)
        probs = torch.softmax(logits, dim=1).cpu().numpy()
    return probs
