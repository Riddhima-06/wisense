"""WebSocket /ws/live endpoint supporting Mode A (Dataset Replay) and Mode B (Live Hardware Bridge)."""

import asyncio
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.database import SessionLocal
from app.models.tables import Dataset, Device, MLModel, Prediction
from app.services.device_adapters import get_device_adapter
from app.services.replay_service import DatasetReplaySession

router = APIRouter(tags=["Live Monitoring"])


@router.websocket("/ws/live")
async def live_monitoring_ws(websocket: WebSocket):
    await websocket.accept()
    streaming_task: Optional[asyncio.Task] = None

    async def stop_stream():
        nonlocal streaming_task
        if streaming_task and not streaming_task.done():
            streaming_task.cancel()
            try:
                await streaming_task
            except asyncio.CancelledError:
                pass
        streaming_task = None

    try:
        await websocket.send_json(
            {
                "type": "status",
                "connected": True,
                "hardware_connected": False,
                "mode": "idle",
                "message": "WebSocket connected. Select Dataset Replay or connect a Live Hardware CSI receiver.",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )

        while True:
            msg = await websocket.receive_json()
            action = msg.get("action")

            if action == "ping":
                await websocket.send_json({"type": "pong", "timestamp": datetime.now(timezone.utc).isoformat()})
                continue

            if action == "stop":
                await stop_stream()
                await websocket.send_json(
                    {
                        "type": "status",
                        "mode": "idle",
                        "hardware_connected": False,
                        "message": "Monitoring stream stopped.",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
                continue

            if action == "start_replay":
                await stop_stream()
                dataset_id = msg.get("dataset_id")
                model_id = msg.get("model_id")
                interval_ms = max(200, min(int(msg.get("interval_ms", 900)), 5000))
                conf_th = float(msg.get("confidence_threshold", 0.6))
                anom_th = float(msg.get("anomaly_threshold", 0.0))

                db = SessionLocal()
                try:
                    ds = db.query(Dataset).filter(Dataset.id == dataset_id).first() if dataset_id else None
                    if not ds or not Path(ds.file_path).exists():
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": "Selected dataset not found. Upload or load a CSI dataset first.",
                            }
                        )
                        continue
                    model_row = (
                        db.query(MLModel)
                        .filter(MLModel.id == model_id, MLModel.status == "completed")
                        .first()
                        if model_id
                        else None
                    )
                    session = DatasetReplaySession(
                        dataset_path=Path(ds.file_path),
                        adapter_type=ds.adapter_type,
                        dataset_name=ds.name,
                        is_demo_sample=bool(ds.is_demo_sample),
                        model_path=Path(model_row.model_file_path) if model_row and model_row.model_file_path else None,
                        model_name=model_row.name if model_row else None,
                        model_version=model_row.version if model_row else None,
                        confidence_threshold=conf_th,
                        anomaly_threshold=anom_th,
                    )
                    m_id_captured = model_row.id if model_row else None
                    ds_id_captured = ds.id
                finally:
                    db.close()

                await websocket.send_json(
                    {
                        "type": "status",
                        "mode": "DEMO/REPLAY",
                        "hardware_connected": False,
                        "message": (
                            f"Streaming DEMO/REPLAY from '{session.dataset_name}' "
                            + (f"with trained model '{session.model_name}'." if session.loaded_model else "(no trained model selected — waveform only).")
                        ),
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )

                async def replay_loop():
                    while True:
                        frame = session.next_frame()
                        # Persist real model predictions periodically from replay
                        if frame["prediction"] and m_id_captured:
                            p_db = SessionLocal()
                            try:
                                pred_info = frame["prediction"]
                                p_db.add(
                                    Prediction(
                                        model_id=m_id_captured,
                                        dataset_id=ds_id_captured,
                                        predicted_activity=pred_info["predicted_activity"],
                                        raw_top_activity=pred_info["raw_top_activity"],
                                        confidence=pred_info["confidence"],
                                        confidence_threshold=pred_info["confidence_threshold"],
                                        is_unknown=pred_info["is_unknown"],
                                        anomaly_score=pred_info["anomaly_score"],
                                        is_anomaly=pred_info["is_anomaly"],
                                        anomaly_explanation=pred_info["anomaly_explanation"],
                                        class_probabilities=pred_info["class_probabilities"],
                                        source_mode="demo_replay",
                                    )
                                )
                                p_db.commit()
                            finally:
                                p_db.close()

                        await websocket.send_json(frame)
                        await asyncio.sleep(interval_ms / 1000.0)

                streaming_task = asyncio.create_task(replay_loop())
                continue

            if action == "connect_hardware":
                await stop_stream()
                device_id = msg.get("device_id")
                db = SessionLocal()
                try:
                    dev = db.query(Device).filter(Device.id == device_id).first() if device_id else None
                    if not dev:
                        await websocket.send_json(
                            {
                                "type": "hardware_status",
                                "hardware_connected": False,
                                "status": "disconnected",
                                "message": "No hardware device selected. Register an ESP32 CSI receiver in Device Management.",
                            }
                        )
                        continue
                    adapter = get_device_adapter(dev.transport)
                    probe = adapter.probe(dev.config or {})
                    dev.status = probe.status
                    db.commit()
                    await websocket.send_json(
                        {
                            "type": "hardware_status",
                            "device_id": dev.id,
                            "device_name": dev.name,
                            "device_identifier": dev.device_identifier,
                            "transport": dev.transport,
                            "hardware_connected": probe.connected,
                            "status": probe.status,
                            "message": probe.message,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        }
                    )
                finally:
                    db.close()
                continue

            await websocket.send_json({"type": "error", "message": f"Unknown WebSocket action: {action}"})

    except WebSocketDisconnect:
        await stop_stream()
    except Exception:
        await stop_stream()
