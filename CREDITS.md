# BatteryPeek v1.0.0 — Credits & Protocol References

BatteryPeek is distributed under the **GNU GPL-3.0-or-later** license (see [LICENSE](LICENSE) and `dist/LICENSE.txt`).  
The Inter font is distributed under the **SIL Open Font License** (`dist/inter-LICENSE.txt`).  
This site serves its JavaScript modules in source form. No native libraries from third-party projects are bundled.

## Public Protocol & Standards References (v1.0.0)

All browser-side WebHID, Web Bluetooth, and Web Serial readers in `dist/` are written for Web APIs as strictly read-only adapters based on publicly documented packet formats, report sizes, and open standards. Listing a reference below acknowledges public protocol documentation and does not imply endorsement.

| Reference Source & Revision | License | Scope Used in v1.0.0 |
|---|---|---|
| [Wireless-Device-Battery-Monitor (BatteryHub), `0b52cbf7`](https://github.com/ferloom/Wireless-Device-Battery-Monitor/tree/0b52cbf77a3dcf62255b8d557134c2c61e344070) | GPL-3.0-or-later | Public protocol documentation for Rapoo, MCHOSE, HyperX, Corsair Bragi/Slipstream, Redragon/Areson/SinoWealth/Evision, Rongyuan, Semico, ATK/VXE/VGN, AULA, Machenike, Darmoshark, Razer FF14/Kraken V3 Pro Serial, SteelSeries, WLMOUSE, Ninjutso, Pulsar, VAXEE, Endgame Gear, Cooler Master, MSI, NZXT, WOBKEY/PMO, JBL, Sony INZONE/PULSE, Keychron, HECATE, XIBERIA, and shared OEM platforms. |
| [HeadsetControl, `8607b295`](https://github.com/Sapd/HeadsetControl/tree/8607b295be4866fd8b7c1dc2993a82a1eef2d780) | GPL-3.0 | Documented per-PID voltage curves (Logitech G533/G933/G935/G535/G733/G432), ASTRO A50 Gen 5/X, Sony INZONE Buds, Logitech Centurion, Audeze Maxwell, and safety exclusions for audio-interrupting headset modes. |
| [Solaar, `e7304c4c`](https://github.com/pwr-Solaar/Solaar/tree/e7304c4c451cc9bb4f206a914844525e67856a28) | GPL-2.0 | HID++ 1.0 register semantics (`0x07`, `0x0D`) and HID++ 2.0 battery features (`0x1004`, `0x1000`, `0x1001`, `0x1F20`). |
| [OpenRazer, `d2ef6275`](https://github.com/openrazer/openrazer/tree/d2ef6275b0a4b8accc30df10993dd0c2ed7f26dd) | GPL-2.0 | Exact 88-PID table for Razer 90-byte feature battery queries and their per-PID transaction IDs. |
| [SDL HIDAPI, `bdebed7e`](https://github.com/libsdl-org/SDL/tree/bdebed7eaaecc31638cdb0d27dbd445be01a9a70/src/joystick/hidapi) | zlib | Xbox Bluetooth, PlayStation DualShock/DualSense, and Nintendo controller battery report field definitions. |
| [Linux HID drivers](https://github.com/torvalds/linux/tree/master/drivers/hid) | GPL-2.0 | `hid-sony` and `hid-playstation` report layout facts. |
| [BatteryTray, `87743c32`](https://github.com/qu1ncky/BatteryTray/tree/87743c3283d905a00f9044efd56ad9196cd0d1ca) | MIT | Windows `HidP` C-Media `0xFF90` descriptor quirks (`output_report_id == 0` / empty caps), shared receiver behaviors, and safety guards. |
| [HaloBattery, `ee15d11b`](https://github.com/HeyOkay/HaloBattery/tree/ee15d11bf5a360d84db7ef44b9a38930b18ec0fb) | MIT | MCHOSE V9 Pro (`291D:385D` / `0D8C:0343`) and wireless keyboard protocol notes. |
| [TaskbarVitals, `d25a0498`](https://github.com/symNistaken/TaskbarVitals/tree/d25a04983319) | MIT | Wireless HID protocol notes and frame verification vectors. |
| [OpenMouse-Project/mouse-protocol, `986b85a9`](https://github.com/OpenMouse-Project/mouse-protocol/tree/986b85a995d1) | MIT | Cross-reference for CompX, Rongyuan, Nordic, and SinoWealth platforms. |
| [OpenAjazz, `25b43e7e`](https://github.com/shrey715/openajazz/tree/25b43e7e898e) | MIT | AJAZZ keyboard/mouse collection and signature cross-check. |
| [HyperBatteryMonitor, `e8c324b6`](https://github.com/davidsantanaalves/HyperBatteryMonitor/tree/e8c324b6aef4) | MIT | HyperX Kingston (`0951`) and HP (`03F0`) variant cross-check. |
| [USB HID Power Devices & Usage Tables](https://www.usb.org/hid) | Open Spec | Standard `0x0006:0x0020` and `0x0085` battery/power usages. |
| [Bluetooth SIG Battery Service 1.1](https://www.bluetooth.com/specifications/specs/battery-service-1-1/) | Open Spec | GATT `0x180F` (`0x2A19`, `0x2BED`, `0x2A1A`, `0x2901`, `0x2904`) and read-only DIS `0x180A` (`0x2A24`, `0x2A29`). |

## Security & Safety Exclusions in v1.0.0

- **Razer 90-byte feature queries:** Restricted strictly to the 88 documented PIDs using each PID's exact transaction ID (zero blind probing).
- **Audio-interrupting headset modes:** Logitech G435 (`046D:0ADF`/`0ACB`) and Razer remote/updater-mode revisions (`1532:1014`, `0555`, `0A49`, `053A/C`, `054E/50/52`) are explicitly excluded.
- **Generic Evision probing:** Blocked on unverified `0x320F` keyboards to prevent spurious key injection.
- **Generic ADC voltage curves:** Logitech HID++ `0x1F20` only uses documented per-PID curves.
- **DFU / Bootloader & unsafe cables:** Hitscan DFU (`3770:1136/1300`), Sprime bootloader (`1915:AC0B`), FNATIC BOLT cable (`2F0E:0204`), MCHOSE S9 Pro on `291D:385D`, and MCHOSE K87S on `3837:3033` are explicitly excluded.
- **API-blocked `GetInputReport` devices:** Alienware AW920H, ENDORFY Viro, AKG N9 Hybrid, and JBL Smart Tx are documented as unavailable on WebHID until browsers expose `receiveInputReport`.
- **Digitizers (`Usage Page 0x0D`):** Strictly passive input-only; never polled with active Feature/Output reports.
