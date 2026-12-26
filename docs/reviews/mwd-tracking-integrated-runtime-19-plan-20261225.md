# Integrated Android runtime draft — 19 proposed checks

Candidate to compile: e3c3a079f47ece2f754dec9cc5dff4ddaa474c00. New harness blob 8f4792043b6757205076208b9d343a3a23019aca, stored separately from frozen source. This readiness work does not authorize any execution, compile, installation, publication or runtime result.

The 13 original tracking scenarios are adapted to the integrated screen's stable selectors and revised cancellation/receipt warnings. Six new checks cover stable control IDs, zero accounting before activity, paid accounting across separate currencies, refund net and gross HNL evidence boundary, cancellation after confirmation, and unique synthetic receipt deletion. Expected example numbers are fictional, static arithmetic only.

| # | Proposed runtime assertion |
|---|---|
|1|Offline launch and DEMO banner|
|2|Default USD/HNL quote|
|3|Stable field/control IDs and disabled state|
|4|Quoted scenario has zero financial records|
|5|Invalid amount prevents progression|
|6|Custom decimal amount and unapplied amount guard|
|7|Confirmation without funding|
|8|Receipt creation and duplicate prevention|
|9|Simulated delivery and receipt update|
|10|USD funding and HNL gross payout separated|
|11|Terminal refund and receipt filter|
|12|USD net zero without assumed HNL recovery|
|13|Cancellation before confirmation|
|14|Cancellation after confirmation without modeled funding|
|15|Expiry with zero modeled records|
|16|Unique synthetic receipt deletion; other receipts retained|
|17|Independent asset safety notices|
|18|Spanish/English switch preserves quote and stable IDs|
|19|Fresh process resets session-only data|

The test script restricts installation to a single designated disposable hosted-runner emulator, verifies the fresh internal APK hash and disables networking before installation. The previous frozen-candidate runner is not modified. The new harness uses strict resource-id matching and checks displayed labels; React Native/Android accessibility exposure, exact disabled behavior, and UI automation reliability are not yet experimentally verified. Fail closed rather than silently accepting missing selectors.

Before execution, separately authorize a protected build of the integrated source, then separately authorize an isolated runtime workflow pinned to the exact harness and proven emulator setup. No app from this branch has yet been built or run. The successful 6/6 synthetic accounting results do not substitute for the 19 proposed UI cases. No Supabase, saldos, main, installed user app, hosted credentials or real funds changes.
