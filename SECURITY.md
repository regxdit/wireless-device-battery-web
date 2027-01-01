# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `1.0.x` | Yes |

## Security & Hardware Safety Model

BatteryPeek is designed as a **100% static, read-only, zero-telemetry** browser application:

- **Strict Read-Only Hardware Boundary:** No protocol driver may send commands that alter DPI, RGB/lighting, profiles, polling rate, mode switching, audio routing, pairing, calibration, memory, or firmware. DFU/bootloader PIDs are refused and digitizers (`Usage Page 0x0D`) are strictly passive.
- **Content Security Policy:** `dist/index.html` enforces `default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; script-src 'self'; style-src 'self'`.
- **Offline Integrity Verification:** Every cached asset in `dist/sw.js` is validated against its SHA-256 digest before serving.
- **Privacy:** Device serial numbers (`0x2A25`, `serialNumber`), Bluetooth MAC addresses, and battery history are never collected or persisted.

## Reporting a Vulnerability or Unsafe Hardware Command

If you discover:
- a protocol handler that sends an unintended write or causes audio/input disruption on a physical peripheral,
- a cross-site scripting (XSS), CSP bypass, or Service Worker integrity issue, or
- an untrusted firmware string sanitization flaw,

please **do not** open a public issue with exploit details. Instead, use GitHub's **[Private Vulnerability Reporting](../../security/advisories/new)** on this repository.

Please include:
1. Affected version (`1.0.x`) and browser/OS version;
2. Device `VID:PID` and non-personal HID/BLE descriptor (never include serial numbers or Bluetooth MAC addresses);
3. Reproduction steps or minimal proof of concept.
