# Changelog

All notable changes to **BatteryPeek** are documented here.  
Versioning follows `1.0.0` -> `1.0.1` -> ... -> `1.0.9` -> `1.1.0`.

## [1.0.3]

### Added
- **Official Repository Links in the Web App:** Added a subtle, theme-matched GitHub icon link in the top navigation bar and a `GitHub` link alongside `Licenses` in the footer pointing to `https://github.com/regxdit/wireless-device-battery-web` (`target="_blank" rel="noopener noreferrer"`), with zero external requests on page load and full responsive verification from `320px` to `2560px` across all 9 languages.

## [1.0.2]

### Fixed
- **Automatic PWA Updates (No `Ctrl+Shift+R` Needed):** `dist/sw.js` now calls `self.skipWaiting()` strictly after all 29 assets pass SHA-256 verification during `install`, preventing new releases from stalling in the `waiting` state.
- **Safe Auto-Reload & Background Update Checks:** `dist/app.js` listens for `controllerchange` and automatically reloads once when no peripheral sessions are active (`monitor.sessions.size === 0`), without ever interrupting live battery monitoring of connected devices. Pinned tabs also check `reg.update()` when returning to foreground (throttled to 15 minutes when online).

## [1.0.1]

### Added
- **Keyboard Productivity Shortcuts:** Added `Alt+M` to toggle the Document Picture-in-Picture mini-window and `Alt+R` to refresh all connected pollable peripherals while respecting busy locks and polling guards.
- **Edit Dialog Keyboard UX:** Auto-focuses and selects the device nickname field when opening the edit modal and saves immediately on `Enter`.
- **Social Preview Metadata:** Added same-origin Open Graph and Twitter Card metadata (`./bp512.png`) in `dist/index.html` while keeping strict CSP (`connect-src 'none'`).
- **Accessible Toolbar State:** Synced `aria-pressed` state on layout (`#compact`) and mini-window (`#mini`) toolbar buttons for visual highlight and screen readers.
- **Open-Source Community Files:** Added `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, and `.github/dependabot.yml`, and switched `.github/workflows/pages.yml` to manual `workflow_dispatch` so self-hosters can deploy to GitHub Pages on demand without colliding with Cloudflare Pages production hosting.

## [1.0.0]

### Initial Release
- 100% static, offline-capable PWA with SHA-256 verified Service Worker cache (`dist/sw.js`), strict read-only safety, zero telemetry, 9 UI languages, 3 layouts, and Document Picture-in-Picture mini-window.
- **1,818 verified VID/PID pairs** plus universal USB HID (`0x0006:0x0020`, `0x0085`), Bluetooth LE Battery Service 1.1 (`0x180F` multi-component ZMK/TWS with sanitized `0x2901` labels), and 5 allowlisted Web Serial transports.
- Structural Windows WebHID reliability: 100% `knowsDevice()` + `isSerialOnly()` coverage with multi-interface `otherInterface` guidance and `exclusionFilters`, full 63/64-byte numbered report parity, automatic merged-collection isolation, and Windows `HidP` C-Media `55 65` headset compatibility.
