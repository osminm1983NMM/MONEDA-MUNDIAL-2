# V6 server proposal cross-check — 2026-12-21

Static source review only. Client revision 99544f75f5f33186ddeb20d37ca0f7575b8a8789. Separate server proposal branch integration/demo-session-release-gate-20261208, observed revision 936851c9de52fc63434ec2e481cd539717e7c49c. Not evidence of deployment.

Four of the 17 inventoried RPCs have matching named inputs in the reviewed proposal scripts/proposals/demo-financial-live-session-guard.sql (blob b64643eb112f209b39f571b217fef374b989c4ee):
- mwd_contribute_demo(p_amount_cents bigint, p_request_id uuid)
- mwd_transfer_demo(p_recipient_code text, p_amount_cents bigint, p_request_id uuid)
- mwd_conversion_quote_demo(p_from_asset text, p_amount_micro bigint, p_client_request_id uuid)
- mwd_conversion_confirm_demo(p_quote_id uuid)

All four are SECURITY DEFINER with empty search_path and check auth.uid() and the live-session guard. Transfer proposal locks wallets in user-ID order, checks reserved funds, correlates existing requests with original transfer parameters. Contribution proposal locks actor wallet and correlates duplicate request parameters. Confirmation locks actor-owned quote. These are observed code paths, not proven runtime behavior.

Session guard proposal scripts/proposals/demo-reservation-session-guard.sql (blob ff07c195262d816e874252f0035acd131bda0f97) checks authenticated/nonanonymous JWT, UUID session ID, matching auth.sessions/auth.users records, expiry, deletion and bans. It revokes direct execution from PUBLIC, anon and authenticated. Compatibility with real Auth schema/claims and revocation races remains unverified.

Critical unresolved release gate: the financial proposal does not contain explicit REVOKE/GRANT statements for its public RPCs. CREATE OR REPLACE can preserve pre-existing privileges; this file alone does not establish effective ACLs. Verify grants and actor authorization for every public RPC, and RLS/table grants, on an explicitly authorized isolated server before activating client network. No claim of an actual deployed vulnerability. The remaining 13 RPCs have not been cross-checked in this pass; default-branch search returned no matches, which does not establish absence. The server proposal files were located on a separate integration branch, not the V6 application commit.

No SQL executed. No hosted connection, no Supabase or balance changes, no main or device changes. Fresh V6 regression remains gated on explicit authorization; physical acceptance separate.
