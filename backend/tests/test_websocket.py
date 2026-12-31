def test_websocket_live_monitoring_replay_and_hardware(client, auth_headers):
    # Ensure at least one dataset and completed model exist
    datasets = client.get("/api/datasets").json()
    if not datasets:
        ds = client.post("/api/datasets/load-demo", headers=auth_headers).json()
    else:
        ds = datasets[0]

    models = client.get("/api/models?status=completed").json()
    if not models:
        m = client.post(
            "/api/models/train?sync=true",
            json={
                "name": "WS Replay Model",
                "dataset_id": ds["id"],
                "architecture": "knn",
                "hyperparameters": {"n_neighbors": 3},
            },
            headers=auth_headers,
        ).json()
    else:
        m = models[0]

    with client.websocket_connect("/ws/live") as ws:
        welcome = ws.receive_json()
        assert welcome["type"] == "status"
        assert welcome["hardware_connected"] is False

        ws.send_json({"action": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"

        # Start DEMO/REPLAY with real trained model
        ws.send_json(
            {
                "action": "start_replay",
                "dataset_id": ds["id"],
                "model_id": m["id"],
                "interval_ms": 200,
            }
        )
        start_status = ws.receive_json()
        assert start_status["type"] == "status"
        assert start_status["mode"] == "DEMO/REPLAY"

        frame = ws.receive_json()
        assert frame["type"] == "csi_frame"
        assert frame["mode"] == "DEMO/REPLAY"
        assert frame["is_live_hardware"] is False
        assert frame["prediction"] is not None
        assert frame["prediction"]["predicted_activity"]

        ws.send_json({"action": "stop"})
        stop_msg = ws.receive_json()
        assert stop_msg["mode"] == "idle"

        # Hardware connect with no device returns honest disconnected state
        ws.send_json({"action": "connect_hardware", "device_id": None})
        hw = ws.receive_json()
        assert hw["type"] == "hardware_status"
        assert hw["hardware_connected"] is False
