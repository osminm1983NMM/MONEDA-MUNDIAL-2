# V6 native compatibility and manifest review — 2026-12-21

Scope: read-only inspection of the exact downloaded laboratory artifact 17493520622 (run 50926967024). No rebuild, installation, APK execution, backend requests or financial operations.

## Independently inspected bytes

- ZIP SHA-256: 00ddb1b1412b0373026c193ad4bb0b137c5732d7bfe1bf1217901913a7d35ddf.
- APK SHA-256: ed962cdc14e60f58dfbab63256cd42a6394243580737a73921cd6421f9708358.
- APK size: 67,779,545 bytes. All outer ZIP entries (15) and inner APK entries passed CRC checks.
- AndroidManifest.xml binary XML decoded directly: package com.monedamundial.app.reconcilelab, versionName 2.0.0, versionCode 1, minSdkVersion 24, targetSdkVersion 36, compileSdkVersion 37.
- application allowBackup=false, extractNativeLibs=false, no explicit debuggable attribute. No camera, microphone, location, contacts or external-storage permissions in the inspected manifest.
- Declared permissions: INTERNET, VIBRATE, USE_BIOMETRIC, USE_FINGERPRINT and the package-specific DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION.
- INTERNET remains declared: offline operation is enforced by the lab source configuration and controlled emulator environment, not by removal of this permission. Do not infer network isolation on an arbitrary connected phone from this manifest.

## Native library inspection

Read ELF program headers (PT_LOAD) and local ZIP header offsets for every native .so. Checked p_align >= 16384 and file-offset/virtual-address congruence modulo 16384. Checked uncompressed ZIP entries and data offset alignment modulo 16384.

| ABI | Libraries | ELF 16 KiB conditions met | ZIP 16 KiB alignment met |
|---|---:|---:|---:|
| arm64-v8a | 17 | 17 | 17 |
| x86_64 | 17 | 17 | 17 |
| armeabi-v7a | 17 | 6 | 17 |
| x86 | 17 | 6 | 17 |

All 68 libraries are stored uncompressed at 16 KiB-aligned ZIP data offsets. The 11 remaining libraries in each 32-bit ABI have 4 KiB minimum segment alignment; no universal 16 KiB compatibility claim is made. The ARM64 and x86_64 static checks are encouraging for 64-bit compatibility, not proof of runtime operation on a 16 KiB device.

## Acceptance boundary

The previous successful emulator run and CI signature verification apply to this exact APK hash. No local official apksigner executable was available in this inspection. The independent cryptographic review is separately documented. Physical Samsung model/ABI/SDK/page size, device-side checks and explicit installation authorization remain outstanding. The historical 60 financial tests and 12 synthetic accounting controls have not been rerun; the existing delivery checklist still calls for fresh evidence. No connected backend acceptance or real-money capability is established. Keep the existing app intact, do not install or replace anything yet.

Main was independently observed at 061400167e629440a5b8647d685ab21fea72503c. No Supabase, balance, app-installation or main changes made.
