# ESP32 & Hardware CSI Integration Guide

WiSense is engineered with a modular `DeviceAdapter` interface (`backend/app/services/device_adapters.py`) so physical CSI receivers can be connected without altering the frontend or ML engine.

## Honesty Policy

WiSense **never simulates or invents a connected hardware device**. Until an actual physical CSI receiver responds on the configured transport, its status remains `disconnected` and Live Monitoring clearly indicates that no hardware is connected.

## Supported Transports

1. **USB Serial (`usb_serial`)**
   - Typical config: `{"port": "COM3", "baud_rate": 921600}` (Windows) or `{"port": "/dev/ttyUSB0", "baud_rate": 921600}` (Linux).
   - Install optional `pyserial` (`pip install pyserial`) on the host machine running the backend.

2. **Wi-Fi Socket (`wifi_socket`)**
   - Typical config: `{"host": "192.168.1.50", "port": 5500}`.
   - Connects to an ESP32/ESP32-S3 or Raspberry Pi (Nexmon) TCP/UDP CSI forwarder.

3. **WebSocket Bridge (`websocket_bridge`)**
   - Typical config: `{"bridge_url": "ws://localhost:8000/ws/live"}`.
   - Allows an external collector script on a separate machine to push parsed CSI frames into WiSense.

## ESP32 (`esp-csi`) Firmware Setup

1. Clone Espressif's official repository: `https://github.com/espressif/esp-csi`.
2. Flash `examples/get-started/csi_recv` onto an ESP32 or ESP32-S3 receiver and `csi_send` (or a regular Wi-Fi AP ping loop) on the transmitter.
3. Configure serial baud rate to `921600`.
4. The firmware outputs CSV lines in the format:
   ```
   CSI_DATA,STA,AA:BB:CC:DD:EE:FF,-48,11,...,[i0,q0,i1,q1,...,i63,q63]
   ```
5. WiSense's `parse_esp32_csi_line()` helper parses the bracketed I/Q vector into subcarrier amplitudes $\sqrt{I^2 + Q^2}$ and phases $\operatorname{atan2}(Q, I)$, which can be buffered into `(T, S)` windows and passed directly to `LoadedCSIModel.predict_window()`.

## Registering & Probing a Device

1. Navigate to **Device Management** (`/devices`).
2. Register your receiver with its device identifier, type, transport, and port/host.
3. Click **Probe** to test live transport reachability. Failed probes are logged honestly in the **Event Centre** (`/events`).
