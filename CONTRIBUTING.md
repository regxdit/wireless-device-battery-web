# Contributing to BatteryPeek (v1.0.0)

Thank you for helping expand safe, accurate, read-only wireless battery monitoring on the Web!

---

## 1. Non-Negotiable Safety & Privacy Rules

Every Pull Request and protocol addition **must** follow these rules:

1. **Strictly Read-Only:**
   - **Never** send commands that alter DPI, RGB/lighting, profiles, polling rate, mode switching, audio routing, pairing, calibration, flash memory, or firmware.
   - **Never** touch DFU / bootloader PIDs or send active Feature/Output reports to digitizer tablets (`Usage Page 0x0D`).
2. **Verified Interface Signatures Only:**
   - Never probe an unknown `VID:PID` blindly or cycle speculative transaction IDs.
   - Require exact `VID:PID` (or standard USB HID `0x06`/`0x85` / BLE BAS `0x180F`), verified `usagePage`, `usage`, report layout, and strict reply validation.
   - Include a **negative test** proving `0` vendor commands are sent when the interface page or report size does not match.
3. **Honest Battery Scale:**
   - Direct firmware percent -> `level(n, charging)`
   - Documented model-specific voltage curve -> `level(n, charging, true)` (never apply a generic curve to an unknown model)
   - Discrete bars -> `{ level: null, bars, scale, charging }`
   - Power-only without level -> `{ level: null, charging: true }` or `{ power: true }`
   - Asleep / disconnected -> `{ off: true }`
4. **Zero Telemetry & Strict `dist/` Isolation:**
   - `dist/` must remain 100% static with CSP `connect-src 'none'`.
   - Never add external URLs, third-party repository references, analytics, or visible brand catalogs inside `dist/`.
   - Never read or commit device serial numbers (`0x2A25`, `serialNumber`) or Bluetooth MAC addresses.
5. **Respect Licenses:**
   - BatteryPeek is licensed under **GPL-3.0-or-later**. Do not copy incompatible code. Document public protocol references and licenses in `CREDITS.md` (outside `dist/`).

---

## 2. How to Collect a Safe HID Descriptor (No Coding Required)

Open **[https://batterypeek.pages.dev](https://batterypeek.pages.dev)** in **Chrome or Edge**, connect your peripheral via USB or 2.4 GHz dongle, press **F12 -> Console**, paste the snippet below, and select your device. It outputs **only** non-personal descriptor metadata (never `serialNumber`):

```js
(async () => {
  const devs = await navigator.hid.requestDevice({ filters: [] });
  const hex = n => '0x' + Number(n).toString(16).toUpperCase().padStart(4, '0');
  console.log(JSON.stringify(devs.map(d => ({
    vendorId: hex(d.vendorId),
    productId: hex(d.productId),
    productName: d.productName,
    collections: d.collections.map(c => ({
      usagePage: hex(c.usagePage),
      usage: hex(c.usage),
      in: c.inputReports.map(r => [r.reportId, r.items.reduce((s, i) => s + i.reportSize * i.reportCount, 0) / 8]),
      out: c.outputReports.map(r => [r.reportId, r.items.reduce((s, i) => s + i.reportSize * i.reportCount, 0) / 8]),
      feat: c.featureReports.map(r => [r.reportId, r.items.reduce((s, i) => s + i.reportSize * i.reportCount, 0) / 8])
    }))
  })), null, 2));
})();
```

Paste the JSON output into a **[New Device Request](../../issues/new?template=new-device.yml)**.

---

## 3. Adding a New Protocol or VID/PID (For Developers)

1. **Choose the right module:**
   - Shared platform VID/PID (CompX, Bitmouse, Rongyuan, Evision, NearLink, Raigor, HECATE, XIBERIA, etc.) -> `dist/known.js`
   - Standalone new protocol -> `dist/waves.js` or `dist/known.js`
   - Register the `VID:PID` in `knowsDevice()` (`dist/protocols.js`) or `knownRows` (`dist/known.js`) so multi-interface wrong-TLC detection and `exclusionFilters` work automatically.
   - Preserve Windows `63`/`64` B numbered report parity (`64`/`65` B total) and `matches55()` for C-Media `0xFF90` headsets.
2. **Add tests & fixtures:**
   - Add positive + negative descriptor/frame tests in `tests/windows-hidp.test.mjs` (or a new `tests/*.test.mjs`).
   - Add fixtures in `tools/fixtures-known.mjs` and regenerate `reports/inventory-1.0.0.csv` via `node tools/inventory.mjs reports/inventory-1.0.0.csv reports/matrix-1.0.0.csv`.
   - Document public references in `CREDITS.md`.
3. **Update Service Worker hashes and run the full verification suite:**
   ```sh
   node tools/offline.mjs
   node tools/check.mjs
   node --test tests/*.test.mjs
   node tests/ui.mjs
   node tests/panel-matrix.mjs
   ```
4. Open a Pull Request describing the device, protocol reference, and whether it was verified on physical hardware or simulation.
