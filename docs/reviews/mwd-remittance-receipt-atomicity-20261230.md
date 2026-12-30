# DEMO remittance receipt consistency — development-only proposal

## Change
The UI previously stored its receipt session separately from the order reducer.
A delayed save could keep using a prior rendered fixture after the active order
or draft advanced. The prior order-bound receipt validator still prevented
fabricated lifecycle data; this change addresses stale UI commands, not an
observed real-money error.

The new composite reducer owns both local states. A save checks the rendered
order revision, lifecycle step, exact draft, currently applied amount and
receipt-session identity. It rebuilds the same synthetic fixture at dispatch
time using the existing canonical quote and tracking modules. Remove and clear
check the receipt-session identity to avoid deleting newly updated records.
A stale command preserves all records and displays a bilingual retry message.
Valid order transitions clear obsolete outcome messages without deleting
historical receipts. Quote policy, event identifiers, six-pillar composition,
existing receipt validation, in-memory capacity and native control IDs remain
unchanged.

## Verification status
- 12/12 receipt reducer cases passed on 2026-12-30 at commit `b0ee848752dd257be713e5ab382c441886312181`.
- The separately pinned 12/12 interaction checks also passed in the same authorized isolated block. See [24-case execution evidence](mwd-remittance-atomic-24-isolated-evidence-20261230.md).
- No workflow added or enabled. No APK build or installation, no device or
  Supabase access, no branch-main changes, no financial operation.
- Source change is a development candidate, not runtime validation.
