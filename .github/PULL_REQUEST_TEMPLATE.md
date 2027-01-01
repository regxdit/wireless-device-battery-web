## Summary
- Device(s) or fix included:
- Connection type(s) (2.4 GHz receiver / USB cable / Bluetooth LE / Web Serial):
- Tested on: [ ] Physical hardware  [ ] Simulated descriptor & frame tests

## Safety & Quality Checklist
- [ ] Strictly read-only (no DPI, RGB, profile, mode, audio, or firmware write commands)
- [ ] Verified exact interface signature (`usagePage`, `usage`, report IDs/sizes) + negative test (`0` writes on mismatch)
- [ ] Registered `VID:PID` in `knowsDevice()` / `knownRows` for multi-interface detection
- [ ] Zero external URLs, telemetry, or third-party repo names added inside `dist/`
- [ ] Updated Service Worker hashes (`node tools/offline.mjs`)
- [ ] Passed `node tools/check.mjs`, `node --test tests/*.test.mjs`, `node tests/ui.mjs`, and `node tests/panel-matrix.mjs`
- [ ] Documented public references & licenses in `CREDITS.md` (if adding a protocol)
