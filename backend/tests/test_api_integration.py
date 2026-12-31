def test_full_end_to_end_api_workflow(client, auth_headers):
    # 1. Health & Auth
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    me = client.get("/api/auth/me", headers=auth_headers)
    assert me.status_code == 200
    assert me.json()["email"] == "researcher@wisense.dev"

    # 2. Load labelled UT-HAR demo sample
    ds_res = client.post("/api/datasets/load-demo", headers=auth_headers)
    assert ds_res.status_code == 201, ds_res.text
    ds = ds_res.json()
    assert ds["is_demo_sample"] is True
    assert ds["sample_count"] == 210

    # 3. Signal Processing Studio run + feature extraction
    proc_res = client.post(
        "/api/processing/run",
        json={
            "name": "Test Butterworth Pipeline",
            "dataset_id": ds["id"],
            "sample_index": 0,
            "subcarrier_index": 0,
            "filter_type": "butterworth",
            "outlier_method": "iqr",
            "normalization": "zscore",
            "window_size": 32,
            "overlap_percent": 50.0,
        },
        headers=auth_headers,
    )
    assert proc_res.status_code == 200, proc_res.text
    proc = proc_res.json()
    assert "raw_stats" in proc and "processed_stats" in proc
    assert len(proc["extracted_features"]) >= 30

    # 4. Train two real models (Random Forest + SVM) synchronously for test determinism
    rf_res = client.post(
        "/api/models/train?sync=true",
        json={
            "name": "Integration RF",
            "version": "1.0.0",
            "dataset_id": ds["id"],
            "architecture": "random_forest",
            "hyperparameters": {"n_estimators": 50},
            "test_size": 0.2,
            "random_seed": 42,
        },
        headers=auth_headers,
    )
    assert rf_res.status_code == 202, rf_res.text
    rf_model = rf_res.json()
    assert rf_model["status"] == "completed"
    assert rf_model["metrics"]["accuracy"] > 0.7

    svm_res = client.post(
        "/api/models/train?sync=true",
        json={
            "name": "Integration SVM",
            "version": "1.0.0",
            "dataset_id": ds["id"],
            "architecture": "svm",
            "hyperparameters": {"C": 2.0, "kernel": "rbf"},
            "test_size": 0.2,
            "random_seed": 42,
        },
        headers=auth_headers,
    )
    assert svm_res.status_code == 202, svm_res.text
    assert svm_res.json()["status"] == "completed"

    # Metrics & Explainability endpoints
    met = client.get(f"/api/models/{rf_model['id']}/metrics")
    assert met.status_code == 200
    assert "confusion_matrix" in met.json()["metrics"]

    exp_sh = client.get(f"/api/models/{rf_model['id']}/explain")
    assert exp_sh.status_code == 200
    assert exp_sh.json()["available"] is True

    # 5. Activity prediction & history
    pred = client.post(
        "/api/activity/predict",
        json={
            "model_id": rf_model["id"],
            "dataset_id": ds["id"],
            "sample_index": 5,
            "confidence_threshold": 0.55,
            "anomaly_threshold": 0.0,
        },
    )
    assert pred.status_code == 200, pred.text
    assert pred.json()["confidence"] > 0.0

    hist = client.get("/api/activity/history")
    assert hist.status_code == 200
    assert len(hist.json()) >= 1

    # 6. Research Experiment creation + PDF & CSV reports
    exp_res = client.post(
        "/api/experiments?sync=true",
        json={
            "name": "KNN Baseline Experiment",
            "dataset_id": ds["id"],
            "model_architecture": "knn",
            "hyperparameters": {"n_neighbors": 5},
            "random_seed": 7,
            "run_immediately": True,
        },
        headers=auth_headers,
    )
    assert exp_res.status_code == 201, exp_res.text
    exp_obj = exp_res.json()
    assert exp_obj["status"] == "completed"

    pdf_res = client.get(f"/api/experiments/{exp_obj['id']}/report/pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.content[:4] == b"%PDF"

    csv_res = client.get("/api/experiments/export/csv")
    assert csv_res.status_code == 200
    assert "f1_macro" in csv_res.text

    # 7. Device registration & honest disconnected probe -> logs event -> acknowledge event
    dev_res = client.post(
        "/api/devices",
        json={
            "name": "Test ESP32 Receiver",
            "device_identifier": "ESP32-PYTEST-01",
            "device_type": "esp32_csi",
            "transport": "usb_serial",
            "config": {"port": "COM99", "baud_rate": 921600},
        },
    )
    assert dev_res.status_code == 201
    dev = dev_res.json()
    assert dev["status"] == "disconnected"

    probe = client.post(f"/api/devices/{dev['id']}/probe")
    assert probe.status_code == 200
    assert probe.json()["connected"] is False

    events = client.get("/api/events")
    assert events.status_code == 200
    ev_list = events.json()
    assert len(ev_list) >= 1
    ack = client.patch(f"/api/events/{ev_list[0]['id']}/acknowledge", headers=auth_headers)
    assert ack.status_code == 200
    assert ack.json()["acknowledged"] is True

    # 8. Dashboard system status
    status_res = client.get("/api/system/status")
    assert status_res.status_code == 200
    st = status_res.json()
    assert st["counts"]["datasets"] >= 1
    assert st["counts"]["trained_models"] >= 2
