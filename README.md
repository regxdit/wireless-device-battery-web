<div align="center">

# BatteryPeek

**Monitor wireless mouse, keyboard, headset, gamepad, and microphone batteries directly in your browser.**  
*100% local · Zero telemetry · Strictly read-only · No desktop app or browser extension required*

<br>

### 🌐 [**Open BatteryPeek Web App → https://batterypeek.pages.dev**](https://batterypeek.pages.dev)

<p>
  <a href="https://batterypeek.pages.dev"><img src="https://img.shields.io/badge/Live%20App-batterypeek.pages.dev-10b981?style=for-the-badge" alt="Open BatteryPeek Web App"></a>
  <a href="https://github.com/regxdit/wireless-device-battery-web/releases/tag/v1.0.3"><img src="https://img.shields.io/badge/Release-v1.0.3-0f172a?style=for-the-badge" alt="Release v1.0.3"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-2563eb?style=for-the-badge" alt="License GPL-3.0"></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Verified%20VID%2FPIDs-1%2C818-0d9488?style=flat-square" alt="1,818 Verified VID/PID pairs">
  <img src="https://img.shields.io/badge/Safety-Strictly%20Read--Only-16a34a?style=flat-square" alt="Strictly Read-Only">
  <img src="https://img.shields.io/badge/Privacy-Zero%20Telemetry-334155?style=flat-square" alt="Zero Telemetry">
  <img src="https://img.shields.io/badge/Languages-9%20Locales-475569?style=flat-square" alt="9 Languages">
  <img src="https://img.shields.io/badge/Built%20With-AI--Assisted%20Engineering-7c3aed?style=flat-square" alt="Built with AI-Assisted Engineering">
</p>

</div>

---

## Quick Start

1. Open **[https://batterypeek.pages.dev](https://batterypeek.pages.dev)** in a Chromium-based desktop browser (**Chrome, Edge, Brave, or Opera**).
2. Click **Connect device** (USB 2.4 GHz receiver, USB data cable, or dock) or **Connect via Bluetooth** (Bluetooth LE).
3. Authorize your peripheral once — BatteryPeek reads live battery levels and charging status directly on your device, with optional **Document Picture-in-Picture** mini-window and offline PWA support.

> **Tip:** Close vendor companion software (M HUB, G HUB, Synapse, iCUE, Armoury Crate, etc.) while connecting over USB so the OS does not hold an exclusive handle on the HID interface.

### Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Alt + A` | Open **Add device** dialog |
| `Alt + V` | Cycle layout (**Standard** / **Compact** / **Minimal**) |
| `Alt + M` | Toggle floating **Document Picture-in-Picture** mini-window |
| `Alt + R` | Refresh all connected pollable peripherals |
| `Alt + S` | Open **Settings** |
| `Enter` | Save device nickname inside the edit dialog |

---

## Why BatteryPeek?

- **100% Local & Private:** Fully static, offline-capable PWA with strict Content Security Policy (`connect-src 'none'`). Zero backend servers, zero analytics, zero persisted battery history, and every cached asset is integrity-checked with **SHA-256** (`dist/sw.js`).
- **Strictly Read-Only Safety:** Never sends commands that modify DPI, RGB lighting, polling rate, profiles, audio mode, pairing, calibration, or firmware. Every vendor route verifies exact interface signatures and rejects mismatched descriptors with **`0` writes**.
- **Multi-Device & Shared-Receiver Ready:** Monitors multiple peripherals simultaneously — including two identical units or multi-device receivers — with strict per-unit state isolation and low overhead.
- **Built for Everyday Use:** Dark-first UI, **3 layouts** (standard, compact, minimal), **Document Picture-in-Picture** floating mini-window, customizable low-battery alerts with hysteresis, and **9 UI languages** (`en`, `pt`, `es`, `fr`, `de`, `it`, `zh`, `ja`, `ko`).

---

## Coverage & Transports

BatteryPeek combines **universal open standards** (working automatically on unlisted devices that follow USB HID or Bluetooth LE specs) with **1,818 verified VID/PID pairs** across major and boutique wireless peripheral brands:

| Category | Transports | Representative Brands & Families |
|---|---|---|
| **Wireless Mice** | WebHID (2.4 GHz / USB cable / dock), BLE | Logitech / G, Razer, Corsair, HyperX, Redragon, Akko, Attack Shark, AJAZZ, Rapoo, MCHOSE, ATK / VXE / VGN, AULA, Delux, Machenike, Darmoshark, WLmouse, LAMZU, Pulsar, Ninjutso, VAXEE, Endgame Gear, Finalmouse, G-Wolves, Scyrox, SteelSeries, ASUS ROG, Glorious, ZOWIE |
| **Keyboards & Split / ZMK** | WebHID, BLE BAS 1.1 (`0x180F` multi-battery) | Keychron, NuPhy, Akko / MonsGeek, EPOMAKER, WOBKEY, AULA, MCHOSE, Royal Kludge, Lofree, Yunzii, Weikav, IQUNIX, Corsair, Logitech, Razer, Apple Magic, ZMK split keyboards |
| **2.4 GHz Headsets & Audio** | WebHID, BLE BAS / GATT, allowlisted Web Serial | Logitech G / ASTRO, HyperX, Corsair, Razer, SteelSeries Arctis / Nova, Sony INZONE / PULSE, JBL Quantum & speakers, Audeze, EPOS, Turtle Beach, MCHOSE, Edifier HECATE, XIBERIA, Jabra, Poly, Soundcore |
| **Gamepads & Controllers** | WebHID, BLE | Sony DualShock / DualSense / Edge, Nintendo Switch Pro & Joy-Con, 8BitDo, GameSir, Flydigi, GuliKit, EasySMX, BIGBIG WON, Xbox BLE |
| **Microphones, Trackballs & Pens** | WebHID (strictly passive on digitizers `0x0D`), BLE | FIFINE, MAONO, Ulanzi, RØDE, Kensington, ELECOM, Wacom, Huion, XP-Pen, Apple Magic Trackpad |
| **Universal Standards** | No closed catalog required | USB HID Battery Strength (`0x0006:0x0020`), USB HID Power Devices (`0x0085`), Bluetooth LE Battery Service 1.1 (`0x180F`: `0x2A19`, `0x2BED`, `0x2A1A`, sanitized `0x2901` labels) |

> **Honest Coverage Policy:** BatteryPeek never fabricates percentages or claims universal coverage where firmware, OS drivers, or browser APIs block access. Classic Bluetooth audio-only devices (HFP/RFCOMM without GATT `0x180F`) are not exposed by Web Bluetooth.

---

## Honest State Reporting

BatteryPeek explicitly distinguishes what the hardware actually reports:

| Indicator | Meaning |
|---|---|
| `74%` | Direct percentage reported by the device firmware |
| `≈75%` | Documented, model-specific voltage/discharge estimate (never a generic curve on unknown hardware) |
| `3/4` | Original discrete bar scale reported by the protocol |
| **Charging / Power** | External power or charging state reported without a battery percentage |
| **Sleeping / Waiting / Stale** | Device asleep, waiting for first spontaneous packet, or reading aged past freshness threshold |

---

## Browser Support

| Transport | Chrome / Edge / Brave / Opera (Desktop) | Firefox | Safari |
|---|---|---|---|
| **USB 2.4 GHz / Cable (WebHID)** | Yes (HTTPS) | No | No |
| **Bluetooth LE (Web Bluetooth)** | Yes (HTTPS) | No | No |
| **USB Serial (Web Serial)** | Yes (allowlisted VID/PIDs) | No | No |
| **Offline PWA & Dashboard UI** | Yes | Yes | Yes |

---

## AI-Assisted Development

This project was **designed, architected, and developed with AI-assisted software engineering** under continuous human direction, review, and hardware testing.

Rather than relying on unverified generated code, every protocol implementation and UI behavior in BatteryPeek is backed by deterministic engineering safeguards:

- **Strict Read-Only & Signature Verification:** Every vendor protocol checks exact interface descriptors (`VID:PID`, `usagePage`, `usage`, report IDs, and payload lengths) and includes negative tests proving **`0` writes** on mismatched interfaces.
- **Automated Verification Suite (CI):** Every push is verified in GitHub Actions across **155 unit tests**, **144 DOM combinations across 9 languages**, **1,844 simulated protocol-to-card scenarios**, and **29 SHA-256 verified offline assets**.
- **Real-Device Validation & Community Review:** Physical devices tested directly on Windows validate real-world OS quirks (such as Windows `HidP` report sizing and multi-interface composite dongles), and community hardware reports are welcomed to expand and verify coverage further.

---

## Contributing

You **do not need to write code** to help make BatteryPeek support more wireless devices!

- Try your peripherals at **[https://batterypeek.pages.dev](https://batterypeek.pages.dev)** first.
- Read **[CONTRIBUTING.md](CONTRIBUTING.md)** for the safe 5-line WebHID descriptor snippet (never shares serial numbers or Bluetooth MAC addresses) and our strictly read-only Pull Request checklist.
- Submit a **[New Device Request](../../issues/new?template=new-device.yml)** or **[Bug Report](../../issues/new?template=bug-report.yml)** anytime.
- Participation is governed by our **[Code of Conduct](CODE_OF_CONDUCT.md)**. For security or unsafe hardware write reports, see **[SECURITY.md](SECURITY.md)**.

---

## Self-Hosting & Local Verification

### Static Hosting (Cloudflare Pages, GitHub Pages, Netlify)
Deploy **only the contents of `dist/`** over HTTPS — no build step required:
- **Build command:** *(none)*
- **Build output directory:** `dist`
- A manual GitHub Pages workflow is included at [`.github/workflows/pages.yml`](.github/workflows/pages.yml) for forks and self-hosters.

### Running the Verification Suite Locally (Node.js 24)
After editing any file inside `dist/`, always regenerate `dist/sw.js` (SHA-256 integrity manifest) before running tests:

```sh
npm install --no-save --no-package-lock linkedom@0.18.12 playwright@1.62.1
node tools/offline.mjs
node tools/check.mjs
node --test tests/*.test.mjs
node tests/ui.mjs
node tests/panel-matrix.mjs
node --expose-gc tests/endurance.mjs
```

Browser E2E verification (Chromium & WebKit):
```sh
npx playwright install chromium webkit
node tests/browser.cjs chromium
node tests/browser.cjs webkit
```

---

## Documentation

- **[CHANGELOG.md](CHANGELOG.md)** — Release history (`1.0.0` -> `1.0.3`)
- **[VALIDATION.md](VALIDATION.md)** — Verification commands and test matrix
- **[REPORT-1.0.3.md](REPORT-1.0.3.md)** — Technical architecture, Windows WebHID fixes, and security model
- **[GAPS-1.0.3.md](GAPS-1.0.3.md)** — Prioritized list of remaining hardware/platform limitations
- **[CREDITS.md](CREDITS.md)** — Public protocol specifications, open-source references, and licenses
- **[SECURITY.md](SECURITY.md)** — Hardware safety model and private vulnerability reporting

---

## License

- **Source Code:** [GNU GPL-3.0-or-later](LICENSE) (also included in `dist/LICENSE.txt`)
- **Inter Font:** SIL Open Font License (`dist/inter-LICENSE.txt`)
