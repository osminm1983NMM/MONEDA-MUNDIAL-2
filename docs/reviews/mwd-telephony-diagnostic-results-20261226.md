# Android telephony diagnostic — 26 Dec 2026

Owner approval recorded in d01585f4f9fb41932799d822c8f90f9642410acf. [Run 51983201298](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51983201298), job 160724214274, completed/failure; exit 4 is a deliberate fail-closed infrastructure gate.

- Exact authorization and both diagnostic pins passed; the official default Android API 35 x86_64 disposable TCG emulator connected and booted (TCG_AVD_BOOT_OK).
- Telephony features were advertised, and the system package query returned /system/priv-app/TeleService/TeleService.apk. For six bounded service checks the phone service was not found. Presence of the package does not establish process/service initialization.
- The emulator was discarded. No app compilation or installation, no Android UI cases, no hosted credentials, Supabase, balance, main or real money changes.
- This establishes an infrastructure blocker rather than a remittance or APK functional failure. Do not interpret the missing service as absence of telephony, relax the offline gate, or simply repeat this exact AVD run. The recorded CPUID feature warnings are not proof of the cause.
- Next proposal: separately authorize a disposable official alternate API 35 x86_64 system image, or a compatible administrator-provisioned accelerated host. Inspect the phone service before any APK build/installation; keep all original network, device, and APK identity guards. A failed alternate must stop, not waive them.
