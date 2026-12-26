# Synthetic receipt hardening evidence

- Source workflow commit: `7492c0a4bc410d05e39c866b2f64eb61d7a77066`.
- GitHub Actions run: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51892450243
- Job: 160436800512. Conclusion: success. Log: `10/10 synthetic receipt assertions passed`.
- Covered: minimum, maximum, below/above limits, incorrect fee, destination and total, settlement flag, duplicate and status progression.
- Scope: independent draft module, synthetic USD/HNL fixtures only. Not evidence of production FX, real settlement, Android runtime or Supabase integration.
- Integration gate: review callers and canonical quote contract; obtain approval for integration and subsequent regression execution. Do not merge main or deploy from this evidence alone.
