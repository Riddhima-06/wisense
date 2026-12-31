import io
from pathlib import Path

from ml.data_loader import load_csi_dataset
from ml.data_loader.sample_generator import generate_ut_har_demo_csv, generate_ut_har_demo_npz


def test_ut_har_npz_and_csv_parsing(tmp_path: Path):
    npz_path = generate_ut_har_demo_npz(
        tmp_path / "sample.npz", samples_per_class=6, window_length=32, num_subcarriers=15
    )
    csi = load_csi_dataset(npz_path, adapter_type="ut_har")
    assert csi.sample_count == 42  # 7 UT-HAR classes * 6
    assert csi.window_length == 32
    assert csi.num_subcarriers == 15
    assert csi.phase is not None
    assert csi.subject_ids is not None
    assert len(csi.activities) == 7

    csv_path = generate_ut_har_demo_csv(
        tmp_path / "sample.csv", samples_per_class=3, window_length=16, num_subcarriers=8
    )
    csi_csv = load_csi_dataset(csv_path, adapter_type="ut_har")
    assert csi_csv.sample_count == 21
    assert csi_csv.num_subcarriers == 8
    assert len(csi_csv.activities) == 7


def test_dataset_upload_validation_rejects_bad_files(client):
    # Unsupported file extension
    res = client.post(
        "/api/datasets/upload",
        files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")},
        data={"adapter_type": "ut_har"},
    )
    assert res.status_code == 400
    assert "Unsupported file type" in res.json()["detail"]

    # Empty CSV
    res_empty = client.post(
        "/api/datasets/upload",
        files={"file": ("empty.csv", b"", "text/csv")},
        data={"adapter_type": "ut_har"},
    )
    assert res_empty.status_code == 400

    # Non-numeric garbage CSV
    res_bad = client.post(
        "/api/datasets/upload",
        files={"file": ("bad.csv", b"label,note\nwalk,hello\nrun,world\n", "text/csv")},
        data={"adapter_type": "ut_har"},
    )
    assert res_bad.status_code == 422


def test_dataset_upload_preview_and_delete(client, auth_headers, tmp_path: Path):
    csv_path = generate_ut_har_demo_csv(
        tmp_path / "upload_test.csv", samples_per_class=3, window_length=16, num_subcarriers=8
    )
    with open(csv_path, "rb") as f:
        res = client.post(
            "/api/datasets/upload",
            files={"file": ("upload_test.csv", io.BytesIO(f.read()), "text/csv")},
            data={"name": "Pytest UT-HAR CSV", "adapter_type": "ut_har"},
            headers=auth_headers,
        )
    assert res.status_code == 201, res.text
    ds = res.json()
    assert ds["sample_count"] == 21
    assert ds["is_demo_sample"] is False

    # Preview
    prev = client.get(f"/api/datasets/{ds['id']}/preview?sample_index=0")
    assert prev.status_code == 200
    assert len(prev.json()["amplitude_preview"]) == 16

    # Delete requires auth
    del_unauth = client.delete(f"/api/datasets/{ds['id']}")
    assert del_unauth.status_code == 401

    del_ok = client.delete(f"/api/datasets/{ds['id']}", headers=auth_headers)
    assert del_ok.status_code == 204
