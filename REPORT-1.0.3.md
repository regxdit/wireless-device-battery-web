# Technical Report — BatteryPeek v1.0.3

**Application:** BatteryPeek (`v1.0.3`)  
**License:** GNU GPL-3.0-or-later  
**Architecture:** 100% static HTTPS web application (`dist/`), zero build step, zero external network requests (`connect-src 'none'`), offline PWA with SHA-256 verified Service Worker cache.

---

## 1. Core Capabilities (v1.0.3)

- **1,818 verified VID/PID pairs** across wireless mice, mechanical/magnetic keyboards, 2.4 GHz headsets, TWS earbuds, gamepads/controllers, wireless microphones, trackballs, and shared OEM platforms, plus universal routes requiring no closed catalog:
  - **USB HID Standard:** `0x0006:0x0020` (Battery Strength) and `0x0085` (Battery System: `0x64`–`0x67`, `0x42`, `0x44`–`0x45`, `0xD0`–`0xD1`), with ratio calculation only when `RemainingCapacity` and `FullChargeCapacity` share matching units, and strict passive-only handling for digitizers (`Usage Page 0x0D`).
  - **Bluetooth LE GATT (BAS 1.1 & ZMK):** Multiple simultaneous `0x180F` services (split keyboards, TWS earbuds/case), `0x2A19`, `0x2BED`, `0x2A1A` (rejecting contradictory bits), sanitized `0x2901` User Description labels, `0x2904` Presentation Format, notify-only/indicate-only/read-only support, and optional read-only DIS `0x180A` (`0x2A24` Model / `0x2A29` Manufacturer only — never `0x2A25` Serial Number).
  - **Allowlisted Web Serial:** 5 verified serial-only routes (4 ATK N9 + Razer Kraken V3 Pro) with framing, junk rejection, and clean stream teardown.
- **Honest Reading Engine (`dist/monitor.js`):**
  - Strictly separates session, authorized device, collection/interface, component slot, connection generation, and reading source.
  - Monotonic clock (`performance.now()`) for jump confirmation deadlines, 45 s transport-switch anchors, and protected 300 s polling intervals.
  - Independent age tracking for battery level vs power state; never fabricates percentages for power-only or discrete bar scales; prevents provisional wake spikes, cable-freeze artifacts, and state leakage when swapping identical hardware.

---

## 2. Structural Detection & Windows Compatibility Engine

1. **Multi-Interface Wrong-TLC Recovery & `exclusionFilters` (`100%` VID/PID coverage):**
   - `knowsDevice(vid, pid)` + `isSerialOnly(vid, pid)` cover **100% of all 1,818 supported pairs** (with unsigned 32-bit keys supporting VIDs `>= 0x8000`).
   - When a user selects a non-battery interface (such as `0x000C` audio buttons) on a composite USB dongle:
     1. If the battery interface is already active in `sessions`, it refreshes/unhides instead of showing a false error.
     2. If a single unambiguous authorized sibling exists in `navigator.hid.getDevices()`, it attaches automatically (never guessing when two identical units exist).
     3. Otherwise, it displays the persistent `otherInterface` guidance banner across all 9 locales. Unrelated connected peripherals never dismiss this banner; clicking the contextual action button passes standard WebHID `exclusionFilters` to hide the rejected interface in the browser picker.
2. **Windows `HidP` C-Media `55 65` Compatibility (`matches55`):**
   - On Windows, `HidP_GetValueCaps` frequently exposes C-Media `0xFF90` headset collections with empty `outputReports: []` / `inputReports: []`, empty `items: []`, or `reportId: 0` instead of `0x55`.
   - `matches55()` + `HidLink` (`outputSize: 63`, `tryUnnumbered`, collection-scoped length lookup, `4..65` B reply decoding on `reportId: 85` or `0`, empty-frame `[55, 65, 00, 00]` & echo filtering, single retry on dropped query, and `0xFF90 > 0xFF22` prioritization) resolves this across the entire C-Media `55 65` family (MCHOSE V9 Pro `291D:385D` & `0D8C:0343`, G9 Pro, X9, V9 Turbo/Turbo+, ATK N9 V2, FIFINE HT6, Corsair HS35 v3, VXE V1, AULA A7Pro/A8, XIBERIA, iKF, Picun, TAIDU, Lunacy Louder, Graphite 2 Pro, Lomz, Crave Pro) while strictly rejecting `0x000C`, malformed report sizes, and MCHOSE S9 Pro.
3. **Automatic Merged-Collection Isolation & 63/64 B Parity:**
   - `profile()` automatically binds single-collection vendor readers to their exact matched collection when Windows merges sibling collections (e.g. keyboard `0x0001:0x0006` 1 B LEDs + `0xFF60:0x0061` 64 B vendor), preventing false `Ambiguous HID report` errors (and clearing the binding if falling back to standard HID).
   - All numbered 63/64-byte HID drivers accept both 63-byte (`64` B total) and 64-byte (`65` B total) Windows payloads while preserving strict malformed-size rejection.

---

## 3. Coverage Breakdown by Category (Zero Duplicates)

Exact totals from `reports/inventory-1.0.3.csv` (**1,818 unique VID/PID pairs**, `0` identification-only rows):

| Group | Scope | Verified VID/PID Pairs |
|---|---|---:|
| Core Gaming & Peripheral Brands | Logitech/G/ASTRO, Razer, HyperX, Corsair, Redragon, Akko/MonsGeek, EPOMAKER, 8BitDo, Attack Shark, AJAZZ, Rapoo, MCHOSE, ATK/VXE/VGN/MADLIONS, AULA, Delux, Machenike, Darmoshark | **759** |
| Competitive & Ultralight Mice | WLmouse, LAMZU, Pulsar, Ninjutso, VAXEE, Endgame Gear, Finalmouse, G-Wolves, Scyrox, Arbiter, Sprime, Pwnage, Glorious, ZOWIE, DAREU, RAWM, etc. | **397** |
| Mechanical, Magnetic & Custom Keyboards | Keychron, NuPhy, RK, WOBKEY/PMO, Weikav, IQUNIX, Yunzii, Lofree, LEOBOG, Ducky, Varmilo, CHERRY, ENDORFY, FL ESPORTS, HATOR, ZMK BLE split | **80** |
| Major PC Hardware Ecosystems | SteelSeries, ASUS ROG/TUF, MSI, Cooler Master, Alienware/Dell, HP, Lenovo, Microsoft, Apple, NZXT, Fractal Design | **153** |
| Controllers & Gamepads | Sony DualShock/DualSense, Nintendo Switch/Joy-Con, GameSir, Flydigi, BEITONG, BIGBIG WON/MOJHON, ZD, Steam Controller | **66** |
| 2.4 GHz Headsets, Audio & USB Microphones | Sony INZONE/PULSE, JBL, EPOS, Audeze, Turtle Beach, Edifier HECATE, Jabra, Poly, Yealink, XIBERIA, iKF, FIFINE, MAONO, Ulanzi | **151** |
| Regional & Shared OEM Platforms | HAVIT, Raigor, Evision, Semico, CompX, Rongyuan, SinoWealth, Telink, NearLink | **189** |
| Trackballs, Digitizers & Productivity | Kensington, ELECOM, passive `Usage Page 0x0D` tablets/pens | **3** |
| **Total** | **All verified VID/PID pairs (+ dynamic HID++ / USB HID / BLE BAS 1.1)** | **1,818** |

---

## 4. Performance, Security & Endurance

- **Static isolation (`tools/check.mjs`):** 29 versioned assets in `dist/sw.js`, SHA-256 integrity verification, CSP `connect-src 'none'`, zero external requests, zero third-party repository names in `dist/`.
- **Latency (Chromium 151):** connect -> card `16.8 / 17.4 ms` (p50/p95), packet -> card `13.2 / 14.4 ms`, disconnect -> removal `16.4 / 17.5 ms`.
- **Memory & polling:** `2,018 -> 2,098 KiB` JS heap (0 -> 12 cards), `0 queries/min` on passive readers and hidden tabs (without active PiP).
- **Endurance (`tests/endurance.mjs`):** 100k HID cycles, 1M in-memory sessions, 100k swaps, 10k failures, 10k BLE cycles, 24 virtual hours in `717 ms` with zero leaked listeners or timers.
