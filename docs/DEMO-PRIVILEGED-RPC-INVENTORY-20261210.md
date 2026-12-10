# Inventario RPC privilegiadas DEMO — 2026-12-10

Solo lectura de pg_proc y privilegios efectivos. No se invocaron funciones financieras. Los marcadores textuales no demuestran que todas las ramas apliquen la autorización correctamente; la huella MD5 se usa exclusivamente para detectar cambios, no como firma criptográfica.

Clasificación observada: {"direct_session_reference":20,"review_session_guard":3,"owner_helper_reference":35}. Todas tienen search_path vacío; ninguna permite EXECUTE al rol anon. Se revisaron las definiciones de ambos assert_owner: verifican auth.uid(), sesión viva y rol owner. También se revisaron los controles explícitos de mwd_owner_demo_fee_catalog, mwd_owner_summary_demo y mwd_owner_update_demo_fee. Las tres excepciones son historial, cotización y catálogo de países, cubiertas por propuesta de ensayo previa. Falta revisión completa de flujo, autorización de objetos, grants transitivos y sesión. No revocar EXECUTE en bloque. No se aplicó migración; respaldo recuperable pendiente.

| Función | Argumentos | Propietario | Huella | Clasificación estática |
|---|---|---|---|---|
| mwd_agent_my_scope_demo |  | postgres | bcd6253b056fff31c18b93ae6f57c2d5 | direct_session_reference |
| mwd_cancel_payment_request_demo | p_payment_id uuid | postgres | 820c445f167fd01bd515d3bd514d8862 | direct_session_reference |
| mwd_contribute_demo | p_amount_cents bigint, p_request_id uuid | postgres | 03268780756235789af308d055097d42 | direct_session_reference |
| mwd_conversion_confirm_demo | p_quote_id uuid | postgres | e366f92dbf9487037fb40dba122f44ec | direct_session_reference |
| mwd_conversion_quote_demo | p_from_asset text, p_amount_micro bigint, p_client_request_id uuid | postgres | d0461f34333daa4760db17b57b9ecf8e | direct_session_reference |
| mwd_conversion_reconcile_demo | p_quote_id uuid | postgres | c5706832f1605337734349f5b109938f | direct_session_reference |
| mwd_conversion_wallet_demo |  | postgres | 677459817bb8ba5386532be9a9c25878 | direct_session_reference |
| mwd_demo_reservation_list_v1 | p_limit integer, p_before_at timestamp with time zone, p_before_id uuid | postgres | f8de1e4831e02f14b86c1de9a22b4850 | direct_session_reference |
| mwd_demo_reservation_wallet_v1 |  | postgres | a73abec51f1fb4c3a6e3f28d63d58514 | direct_session_reference |
| mwd_get_payment_request_demo | p_payment_id uuid | postgres | 587a2fac2325c34f250fe1364b2a7150 | direct_session_reference |
| mwd_history_demo |  | postgres | ffebc25f4a31ce7153b84a8bbbf14796 | review_session_guard |
| mwd_operation_status_demo | p_request_id uuid | postgres | fd5eb609aa52c5f42184efcb79b58b07 | direct_session_reference |
| mwd_owner_accounting_alerts_demo |  | postgres | 2dda18caed3b63ba5b25873db013aca7 | owner_helper_reference |
| mwd_owner_agent_access_demo | p_user_id uuid, p_partner_id uuid, p_action text, p_reason text, p_valid_days integer | postgres | 280856ac566d6943b9207eb874737d06 | owner_helper_reference |
| mwd_owner_agent_audit_demo |  | postgres | f403d388ca5ed7ca3339b773e81d7f97 | owner_helper_reference |
| mwd_owner_agent_list_demo |  | postgres | 2c09a148c2f3540a04638599624da49b | owner_helper_reference |
| mwd_owner_assign_payout_design_demo | p_order_id uuid, p_partner_id uuid, p_location_id uuid, p_request_id uuid | postgres | 806318b859471622b993f4cdd43ce31f | owner_helper_reference |
| mwd_owner_cancel_pickup_code_demo | p_order_id uuid | postgres | a89aaa34a9a065916d832e65742b4e1e | owner_helper_reference |
| mwd_owner_complete_payout_sample_demo | p_order_id uuid, p_request_id uuid | postgres | 7bac3384ae10b626aab097b27bdb4cbd | owner_helper_reference |
| mwd_owner_conversion_dashboard_demo |  | postgres | ce8642bea05338c5cc55f7d027bdc454 | owner_helper_reference |
| mwd_owner_conversion_policy_demo | p_active boolean, p_stable_per_coin numeric, p_fee_bps integer, p_reason text, p_expected_updated_at timestamp with time zone | postgres | e80a111ead59a5503a27877e12468575 | owner_helper_reference |
| mwd_owner_demo_fee_catalog |  | postgres | a8130a36837eaf72317a4be9ceaf711c | direct_session_reference |
| mwd_owner_issue_pickup_code_demo | p_order_id uuid, p_request_id uuid | postgres | 2eae584233bef0197ccf98d417c73407 | owner_helper_reference |
| mwd_owner_mock_beneficiary_check_demo | p_order_id uuid, p_request_id uuid | postgres | 12b8cb28817e784408ecd4cc2f4d7d50 | owner_helper_reference |
| mwd_owner_partner_audit_demo | p_partner_id uuid | postgres | b46ce4478c1fb07ba3dce2717c2a5dc1 | owner_helper_reference |
| mwd_owner_partner_audit_feed_demo | p_country_code text, p_partner_id uuid, p_limit integer | postgres | 9286499b3e34c96546b348e765c28abe | owner_helper_reference |
| mwd_owner_partner_due_diligence_demo | p_partner_id uuid | postgres | 21c4e2c1de73c4aa078b30d44bf31309 | owner_helper_reference |
| mwd_owner_partner_due_diligence_save_demo | p_partner_id uuid, p_requirement_type text, p_review_status text, p_valid_until date | postgres | 7b084e6fa9e9d7342382ac22f9e99516 | owner_helper_reference |
| mwd_owner_partner_engagement_demo | p_partner_id uuid | postgres | fd128ed6464d8c25d5502af8826fb38a | owner_helper_reference |
| mwd_owner_partner_engagement_save_demo | p_partner_id uuid, p_stage text, p_next_followup date | postgres | 2197b2d9b156f5cb0a5e9cfccde84a38 | owner_helper_reference |
| mwd_owner_partner_expiry_dashboard_demo | p_days integer | postgres | 2649fc0f9c1741ab9ec4dad65bb25505 | owner_helper_reference |
| mwd_owner_partner_location_save_demo | p_partner_id uuid, p_display_name text, p_city text, p_currency_code text, p_hours_note text, p_location_id uuid | postgres | 523c1cfba8f6dcfcd32966581eaf847d | owner_helper_reference |
| mwd_owner_partner_locations_demo | p_partner_id uuid | postgres | efd1acdea5d0d8923475d952f6d47f82 | owner_helper_reference |
| mwd_owner_partner_readiness_overview_demo | p_country_code text | postgres | 23b5a2f97feb3ae608a02ec0e588d13c | owner_helper_reference |
| mwd_owner_partner_save_demo | p_legal_name text, p_partner_kind text, p_country_code text, p_partner_id uuid | postgres | 8133354e28ba3fb42fb31f26dd0c766e | owner_helper_reference |
| mwd_owner_partner_set_status_demo | p_partner_id uuid, p_new_status text | postgres | ee5f1eabe098dccf0de9242c3c685c85 | owner_helper_reference |
| mwd_owner_partners_demo |  | postgres | d9615f46050cd21a83459e258345f067 | owner_helper_reference |
| mwd_owner_payout_design_summary_demo | p_order_id uuid | postgres | a75967933d2d9ed65077b6dbfd503a9a | owner_helper_reference |
| mwd_owner_pickup_code_summary_demo | p_order_id uuid | postgres | 493bce69e67fb5360b3a8d91a608c66f | owner_helper_reference |
| mwd_owner_pickup_orders_demo |  | postgres | cf6825e5ff9457e76a7698fa1dc51946 | owner_helper_reference |
| mwd_owner_pickup_security_demo |  | postgres | 7b60f193bb14412819f1f18c0e3987aa | owner_helper_reference |
| mwd_owner_pickup_simulate_demo | p_order_id uuid, p_pickup_code text | postgres | 6b43a9237810c88c3ccbc2975f665a9e | owner_helper_reference |
| mwd_owner_remittance_create_demo | p_destination_country text, p_amount_cents bigint, p_request_id uuid | postgres | 28f83ae59f049b8b3283b8012d9fc8df | owner_helper_reference |
| mwd_owner_remittance_events_demo | p_order_id uuid | postgres | 6dfece9630058096ac26fdb72269310a | owner_helper_reference |
| mwd_owner_remittance_monitor_demo | p_country_code text, p_limit integer | postgres | 6ee5030c4ee303251e5810ee792b8cc9 | owner_helper_reference |
| mwd_owner_remittance_transition_demo | p_order_id uuid, p_new_status text, p_request_id uuid | postgres | 5a24423f25092415b6c89dc6bdb301d7 | owner_helper_reference |
| mwd_owner_remittances_demo |  | postgres | 77f23a5ffee0dc4e649ed3ff01004ed7 | owner_helper_reference |
| mwd_owner_summary_demo |  | postgres | 93dcf6ed639ac7f0528393cd95348c48 | direct_session_reference |
| mwd_owner_try_pickup_code_demo | p_order_id uuid, p_demo_code text, p_request_id uuid | postgres | 9c6b85f84dae7b7d9a8f5e507df1e7a2 | owner_helper_reference |
| mwd_owner_update_demo_fee | p_destination_country text, p_fee_bps integer, p_min_fee_cents bigint | postgres | 7471ad9b35e36719445f468dbbce65bd | direct_session_reference |
| mwd_pay_merchant_demo | p_payment_id uuid | postgres | ecf82d927d20dfa34e99d66951c1b172 | direct_session_reference |
| mwd_pending_recipient_check_demo | p_request_id uuid, p_recipient_code text | postgres | 12afee4156524b6d9a83753f9cbbe5dc | direct_session_reference |
| mwd_pickup_cancel_demo | p_order_id uuid | postgres | 11addc85b40170dbb8a2a62a272ef747 | direct_session_reference |
| mwd_pickup_create_demo | p_destination_country text, p_amount_cents bigint, p_request_id uuid | postgres | b649918222ed28ed9e6ffb96f8d780b2 | direct_session_reference |
| mwd_pickup_my_orders_demo |  | postgres | 1958ad6ebc4a181458f8f66a65a9a4fc | direct_session_reference |
| mwd_quote_international_demo | p_destination_country text, p_amount_cents bigint, p_method text | postgres | 10ca7a495ebbb3fe54c44f1c9b7f0b88 | review_session_guard |
| mwd_transfer_demo | p_recipient_code text, p_amount_cents bigint, p_request_id uuid | postgres | a26969555d11f25086eb9574c46546af | direct_session_reference |
| mwd_world_countries_demo |  | postgres | 9bd1d9b0b5ff5a3ba094346dc1d26049 | review_session_guard |

Consulta reproducible: scripts/audit/demo-privileged-rpc-inventory.sql.
