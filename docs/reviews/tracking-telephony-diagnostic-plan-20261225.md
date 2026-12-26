# Android telephony diagnostic — draft

Prior failed run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51880046931

Scope: disposable hosted AVD only; no APK build, install, real funds, Supabase, or production changes. Separate approval required. Diagnostic script is not wired to CI.

| Observation | Next decision |
|---|---|
| Telephony advertised, phone package absent | Investigate official system image compatibility; do not install APK. |
| Package present, phone service absent | Investigate service initialization and bounded startup readiness; do not install APK. |
| Phone service found | Return to independent offline preflight; service presence alone is not acceptance. |
| Unknown output or timeout | Stop and record infrastructure blocker. |

An alternative official image must undergo the same device identity and offline network gates. No bypass of mobile data, Wi-Fi, airplane mode, default network or route checks. The existing 13 synthetic UI checks remain pending until a separately authorized run completes. No new tests have been executed for this draft.
