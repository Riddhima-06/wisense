from pathlib import Path

from ml.data_loader.base import CSIDatasetData, DatasetAdapter
from ml.data_loader.ut_har import UTHARAdapter, UT_HAR_CLASSES
from ml.data_loader.wifi_wild import WiFiWildAdapter
from ml.data_loader.widar3 import Widar3Adapter
from ml.data_loader.wiar import WiARAdapter

ADAPTER_REGISTRY: dict[str, DatasetAdapter] = {
    "ut_har": UTHARAdapter(),
    "wifi_wild": WiFiWildAdapter(),
    "widar_3": Widar3Adapter(),
    "wiar": WiARAdapter(),
}


def get_adapter(adapter_type: str) -> DatasetAdapter:
    adapter = ADAPTER_REGISTRY.get(adapter_type)
    if adapter is None:
        raise ValueError(
            f"Unknown dataset adapter '{adapter_type}'. Available: {list(ADAPTER_REGISTRY.keys())}"
        )
    return adapter


def load_csi_dataset(file_path: Path, adapter_type: str = "ut_har") -> CSIDatasetData:
    adapter = get_adapter(adapter_type)
    return adapter.load(file_path)


def list_adapters() -> list[dict]:
    return [a.info() for a in ADAPTER_REGISTRY.values()]


__all__ = [
    "CSIDatasetData",
    "DatasetAdapter",
    "UTHARAdapter",
    "UT_HAR_CLASSES",
    "ADAPTER_REGISTRY",
    "get_adapter",
    "load_csi_dataset",
    "list_adapters",
]
