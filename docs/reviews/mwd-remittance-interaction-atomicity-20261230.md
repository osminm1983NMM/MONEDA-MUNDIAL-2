# Remittance interaction atomicity — 2026-12-30

Base: ec10bb070405281704a508aa8829a081ed1ca05b (audited SDK54 candidate). This development branch is **not** a replacement for the frozen 25/51-case sources.

## Defect identified by static reading
The previous UI maintained amount, draft, order revision, lifecycle step and scenario as independent state updates. An advance callback captured a prior quote while its functional step updater could run against newer state; two callbacks from the same render could also increase the step twice. A stale action should not affect another order or skip a displayed transition.

## Change
- A pure local reducer owns the five related fields. Applying a new quote or changing/resetting the scenario commits a new order revision and step zero together.
- Quote calculation and restore bind to the displayed draft. Selection and progress bind to the displayed revision and lifecycle step. Progress re-evaluates the current applied cents/draft and terminal condition.
- Repeated callbacks from the same rendered advance are ignored after the first. Current controls can advance the next state normally.
- Existing labels, IDs, fictional amounts, receipt binding, accounting, other pillars and financial boundaries remain unchanged. Locale remains independent. The UI continues to mark everything synthetic and session-only; no provider calls or transfer authorization.

## Verification boundary
- Static syntax: both new CommonJS sources parsed with Node; all 46 JSX control/test identifier expressions match the base textually. JSX native/bundler parsing was not available and remains pending.
- 12/12 synthetic reducer regression cases passed on 2026-12-30 at commit `a602d9e36023d9f3a99fc646def4441e8ce6420d`, following explicit isolated-execution authorization. See [24-case execution evidence](mwd-remittance-atomic-24-isolated-evidence-20261230.md). This does not cover React rendering or Android builds.
- The prior 60 synthetic cases and protected audited APK were for the frozen base, not this new source. Any future inclusion must update the source manifest, dependency closure and build/runtime gates; do not reuse previous approvals or evidence as acceptance of this change.
- The empty emulator readiness diagnosis is a separate pending block. This patch does not claim to resolve error 137 or Android runtime acceptance.
