from pathlib import Path
from ml.data_loader.base import CSIDatasetData, DatasetAdapter


class Widar3Adapter(DatasetAdapter):
    """Future dataset adapter interface for Widar 3.0 BVP / cross-domain gesture sensing."""

    adapter_id = "widar_3"
    display_name = "Widar 3.0 (Body-Coordinate Velocity Profile — Adapter Interface)"
    expected_schema = (
        "Widar 3.0 6-receiver Intel 5300 CSI / BVP tensor format with torso location, "
        "orientation, and gesture taxonomy. Kept separate to avoid merging incompatible labels."
    )
    status = "interface_ready"

    def load(self, file_path: Path) -> CSIDatasetData:
        raise NotImplementedError(
            "Widar 3.0 adapter requires official Widar 3.0 CSI/BVP files and domain split metadata. "
            "Select the 'ut_har' adapter for UT-HAR compatible CSI recordings."
        )
