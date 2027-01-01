# BatteryPeek v1.0.0 — Validation Summary

**Version:** `1.0.0`  
**Scope:** Static HTTPS web application (`dist/` only — zero native helper, browser extension, backend server, telemetry, or battery history).

## Verification Scope & Honesty

Automated verification was executed on Windows x64 with Node.js 24.24.0, linkedom 0.18.12, and Playwright 1.62.1 (Chromium 151.0.7922.34 and WebKit 26.5) running the real `dist/` modules against deterministic simulated descriptors, HID/BLE/Serial APIs, and frames. **No automated test run certifies physical hardware across all 1,818 pairs.**

## v1.0.0 Verification Metrics

| Check | Result (v1.0.0) |
|---|---|
| Unit & protocol test suite (`node --test tests/*.test.mjs`) | **155 / 155 passed** (UTC, `America/Sao_Paulo`, `Pacific/Auckland`) |
| UI DOM matrix (`tests/ui.mjs`, 9 locales × 3 views) | **144 combinations passed** |
| Full descriptor-to-card matrix (`tests/panel-matrix.mjs`) | **1,844 / 1,844 scenarios passed** |
| Inventoried VID/PID pairs (`reports/inventory-1.0.0.csv`) | **1,818 pairs** (1,817 + 2 HID++ verified to panel, **0** ID-only rows) |
| Multi-interface `knowsDevice()` + `isSerialOnly()` coverage | **1,818 / 1,818 (100%)** |
| Versioned static assets in `dist/sw.js` (`tools/check.mjs`) | **29 assets** verified by SHA-256, CSP `connect-src 'none'` |
| Uncompressed static payload (`dist/`) | **426,342 B** |
| Connect -> card latency p50 / p95 (Chromium) | **16.8 / 17.4 ms** (target <= 20 ms) |
| Packet -> card latency p50 / p95 (Chromium) | **13.2 / 14.4 ms** (target <= 15 ms) |
| Disconnect -> removal latency p50 / p95 (Chromium) | **16.4 / 17.5 ms** |
| JS heap after GC (0 -> 12 cards, Chromium) | **2,018 -> 2,098 KiB** |
| Poll rate (`tools/poll-rates.mjs`: passive / stable / charging / hidden) | **0 / 1.2 / 5 / 0 queries/min** |
| Endurance (`tests/endurance.mjs`: 100k HID cycles, 1M sessions, 24h virtual) | **Passed (717 ms, 0 leaked timers/listeners)** |
| Browser E2E (`tests/browser.cjs`: 5 viewports 320–2,560 px, 9 languages, offline) | **Chromium & WebKit passed (0 errors)** |

See [REPORT-1.0.0.md](REPORT-1.0.0.md) and [GAPS-1.0.0.md](GAPS-1.0.0.md) for architecture details and known platform limits.
