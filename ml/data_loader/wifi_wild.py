from pathlib import Path
from ml.data_loader.base import CSIDatasetData, DatasetAdapter


class WiFiWildAdapter(DatasetAdapter):
    """Future dataset adapter interface for WiFi-Wild multi-environment CSI datasets."""

    adapter_id = "wifi_wild"
    display_name = "WiFi-Wild (Multi-Environment HAR — Adapter Interface)"
    expected_schema = (
        "Dedicated WiFi-Wild complex CSI mat/npz schema (3x3 MIMO, 30/56 subcarriers, "
        "environment_id + subject_id metadata). Kept isolated from UT-HAR label taxonomy."
    )
    status = "interface_ready"

    def load(self, file_path: Path) -> CSIDatasetData:
        raise NotImplementedError(
            "WiFi-Wild adapter schema parser requires official WiFi-Wild raw files and "
            "environment mapping configuration. Use the 'ut_har' adapter for UT-HAR CSV/NPZ/NPY datasets."
        )
