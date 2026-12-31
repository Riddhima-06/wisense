"""Hardware Device Adapter Interfaces for CSI Receivers (ESP32 / ESP32-S3 / Intel 5300 / Nexmon).

IMPORTANT:
These adapters NEVER fabricate live sensor readings or pretend hardware is connected.
When no physical device is reachable on the configured transport, they return an
honest disconnected state and actionable integration diagnostics.
"""

import socket
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


@dataclass
class DeviceProbeResult:
    connected: bool
    status: str
    message: str
    details: dict[str, Any]


class DeviceAdapter(ABC):
    transport_type: str = ""

    @abstractmethod
    def probe(self, config: dict[str, Any]) -> DeviceProbeResult:
        raise NotImplementedError

    @abstractmethod
    def parse_packet(self, raw_payload: str) -> dict[str, Any]:
        """Parse an incoming ESP32 CSI CSV/JSON packet into amplitude/phase arrays."""
        raise NotImplementedError


def parse_esp32_csi_line(line: str) -> dict[str, Any]:
    """Parse an Espressif esp-csi CSV line:
    CSI_DATA,<type>,<mac>,<rssi>,<rate>,...,[i0,q0,i1,q1,...]
    Computes amplitude = sqrt(I^2 + Q^2) and phase = atan2(Q, I).
    """
    import math

    text = line.strip()
    if "[" not in text or "]" not in text:
        raise ValueError("ESP32 CSI packet missing bracketed IQ array '[i0,q0,...]'.")
    iq_str = text[text.index("[") + 1 : text.rindex("]")]
    nums = [float(x.strip()) for x in iq_str.split(",") if x.strip()]
    if len(nums) < 2 or len(nums) % 2 != 0:
        raise ValueError("ESP32 CSI IQ payload must contain an even number of I/Q pairs.")
    amplitudes = []
    phases = []
    for i in range(0, len(nums), 2):
        imag, real = nums[i], nums[i + 1]
        amplitudes.append(round(math.hypot(real, imag), 4))
        phases.append(round(math.atan2(imag, real), 4))
    return {"amplitude": amplitudes, "phase": phases, "subcarriers": len(amplitudes)}


class USBSerialDeviceAdapter(DeviceAdapter):
    transport_type = "usb_serial"

    def probe(self, config: dict[str, Any]) -> DeviceProbeResult:
        port = str(config.get("port", "")).strip()
        baud = int(config.get("baud_rate", 921600))
        if not port:
            return DeviceProbeResult(
                connected=False,
                status="disconnected",
                message="No serial port configured (e.g. COM3 on Windows or /dev/ttyUSB0 on Linux).",
                details={"port": port, "baud_rate": baud},
            )
        try:
            import serial  # type: ignore

            with serial.Serial(port, baudrate=baud, timeout=0.5):
                return DeviceProbeResult(
                    connected=True,
                    status="connected",
                    message=f"Opened serial port {port} at {baud} baud.",
                    details={"port": port, "baud_rate": baud},
                )
        except ImportError:
            return DeviceProbeResult(
                connected=False,
                status="disconnected",
                message=(
                    f"Serial transport configured for {port} ({baud} baud), but 'pyserial' is not installed "
                    "and no physical ESP32 serial stream is attached. Hardware remains honestly disconnected."
                ),
                details={"port": port, "baud_rate": baud, "requires": "pyserial"},
            )
        except Exception as exc:
            return DeviceProbeResult(
                connected=False,
                status="disconnected",
                message=f"Unable to open serial port {port}: {exc}",
                details={"port": port, "baud_rate": baud},
            )

    def parse_packet(self, raw_payload: str) -> dict[str, Any]:
        return parse_esp32_csi_line(raw_payload)


class WiFiSocketDeviceAdapter(DeviceAdapter):
    transport_type = "wifi_socket"

    def probe(self, config: dict[str, Any]) -> DeviceProbeResult:
        host = str(config.get("host", "")).strip()
        port = int(config.get("port", 5500))
        if not host:
            return DeviceProbeResult(
                connected=False,
                status="disconnected",
                message="No ESP32 receiver IP/host configured for Wi-Fi TCP/UDP socket.",
                details={"host": host, "port": port},
            )
        try:
            with socket.create_connection((host, port), timeout=1.0):
                return DeviceProbeResult(
                    connected=True,
                    status="connected",
                    message=f"TCP connection established to CSI receiver at {host}:{port}.",
                    details={"host": host, "port": port},
                )
        except Exception as exc:
            return DeviceProbeResult(
                connected=False,
                status="disconnected",
                message=f"No reachable CSI receiver at {host}:{port} ({exc}).",
                details={"host": host, "port": port},
            )

    def parse_packet(self, raw_payload: str) -> dict[str, Any]:
        return parse_esp32_csi_line(raw_payload)


class WebSocketBridgeDeviceAdapter(DeviceAdapter):
    transport_type = "websocket_bridge"

    def probe(self, config: dict[str, Any]) -> DeviceProbeResult:
        bridge_url = str(config.get("bridge_url", "")).strip()
        return DeviceProbeResult(
            connected=False,
            status="disconnected",
            message=(
                f"WebSocket bridge ready for external ESP32 collector at '{bridge_url or '/ws/live'}'. "
                "Awaiting active hardware bridge packets; no device is currently streaming."
            ),
            details={"bridge_url": bridge_url},
        )

    def parse_packet(self, raw_payload: str) -> dict[str, Any]:
        return parse_esp32_csi_line(raw_payload)


DEVICE_ADAPTERS: dict[str, DeviceAdapter] = {
    "usb_serial": USBSerialDeviceAdapter(),
    "wifi_socket": WiFiSocketDeviceAdapter(),
    "websocket_bridge": WebSocketBridgeDeviceAdapter(),
}


def get_device_adapter(transport: str) -> DeviceAdapter:
    adapter = DEVICE_ADAPTERS.get(transport)
    if not adapter:
        raise ValueError(f"Unsupported transport '{transport}'.")
    return adapter
