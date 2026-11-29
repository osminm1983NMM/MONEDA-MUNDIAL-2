'use strict';
// Generates a rehearsal SQL bundle only. Never connects to a hosted database.
const fs=require('node:fs'),path=require('node:path');
const proposals=[
 'demo-mwd-reservation-core.sql',
 'demo-mwd-reservation-debits.sql',
 'demo-mwd-reservation-expiry.sql',
 'demo-reservation-expiry-discovery.sql',
 'demo-mwd-reservation-api.sql',
 'demo-mwd-reservation-create.sql',
 'demo-reservation-session-guard.sql',
 'demo-reservation-session-enforcement.sql'
];
const endpoints=[
 'public.mwd_demo_reservation_wallet_v1()',
 'public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid)',
 'public.mwd_demo_reservation_cancel_v1(uuid)',
 'public.mwd_demo_reservation_create_v1(uuid,bigint)'
];
function build(){
 const parts=proposals.map(name=>{
  const s=fs.readFileSync(path.join(__dirname,'proposals',name),'utf8');
  const begin=s.match(/^BEGIN;\s*$/gm),commit=s.match(/^COMMIT;\s*$/gm);
  if(begin?.length!==1||commit?.length!==1)throw Error('UNEXPECTED_TRANSACTION_BOUNDARY: '+name);
  return '-- Source: '+name+'\n'+s.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,'');
 });
 return [
 '-- REHEARSAL ONLY. No hosted database deployment.',
 'BEGIN;',
 "SET LOCAL lock_timeout = '5s';",
 "SET LOCAL statement_timeout = '60s';",
 "DO $$ BEGIN IF current_database() <> 'mwd_install_fixture' OR to_regclass('mwd_pickup_private.demo_mwd_reservations') IS NOT NULL THEN RAISE EXCEPTION 'REHEARSAL_DATABASE_REQUIRED'; END IF; END $$;",
 ...parts,
 '-- Do not expose any new client endpoint during installation.',
 ...endpoints.map(e=>'REVOKE ALL ON FUNCTION '+e+' FROM PUBLIC, anon, authenticated;'),
 'COMMIT;'
 ].join('\n\n')+'\n';
}
if(require.main===module)process.stdout.write(build());
module.exports={build,proposals,endpoints};
