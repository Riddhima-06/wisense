from pathlib import Path
from ml.data_loader.base import CSIDatasetData, DatasetAdapter


class WiARAdapter(DatasetAdapter):
    """Future dataset adapter interface for WiAR 16-activity CSI dataset."""

    adapter_id = "wiar"
    display_name = "WiAR (16-Class Activity Recognition — Adapter Interface)"
    expected_schema = (
        "WiAR 30-subcarrier CSI packet recordings covering 16 coarse/fine activities "
        "across 10 volunteers. Separate label taxonomy from UT-HAR."
    )
    status = "interface_ready"

    def load(self, file_path: Path) -> CSIDatasetData:
        raise NotImplementedError(
            "WiAR adapter requires official WiAR dataset files and documented label mapping. "
            "Use the 'ut_har' adapter for UT-HAR CSV/NPZ/NPY datasets."
        )
