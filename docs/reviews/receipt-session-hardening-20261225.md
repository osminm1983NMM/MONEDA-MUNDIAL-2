# Receipt session hardening — static review

Source: scripts/proposals/mwd-remittance-receipt-session.manual.cjs on dev/remittance-demo-tracking-20261225.

Existing guards: synthetic mode, USD/HNL, no settlement/refund/provider authorization, exact integer arithmetic, monotonic event counts, terminal states and capacity.

Review finding: snapshot validates principal + fee = total but does not independently bind destination amount or fee to the fixed DEMO quote contract (25 HNL/USD and USD 2). A caller supplying a fabricated synthetic view could create an internally inconsistent receipt. This is a defense-in-depth issue, not evidence of real-money exposure.

Proposed change: bind receipt creation to the canonical quote builder or independently enforce principal 100–100000 minor units, fee 200 minor units and destination = principal * 25 using BigInt. Review all callers before changing shared behavior. Keep existing synthetic-only guards.

Acceptance cases for separate authorization: valid boundary amounts; mismatched fee; mismatched destination; out-of-range principal; unchanged duplicate and valid status progression. No tests executed; no application code changed.
