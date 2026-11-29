'use strict';
// Disposable PostgreSQL rehearsal only. Not a production scheduler.
const {spawnSync}=require('node:child_process');
if(process.env.CI!=='true'||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='mwd_install_fixture'||process.env.PGUSER!=='fixture')throw Error('DISPOSABLE_FIXTURE_REQUIRED');
function query(sql){
 const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-c',sql],{
  encoding:'utf8',timeout:12000,maxBuffer:65536,
  env:{...process.env,PGOPTIONS:'-c statement_timeout=8000 -c lock_timeout=3000'}
 });
 if(r.error||r.status!==0)throw Error('FIXTURE_QUERY_FAILED');
 return r.stdout.trim();
}
const candidates=JSON.parse(query("SELECT coalesce(json_agg(wallet_user_id),'[]'::json) FROM mwd_pickup_private.find_overdue_mwd_wallets_v1(50)"));
if(!Array.isArray(candidates)||candidates.length>50||new Set(candidates).size!==candidates.length||candidates.some(x=>typeof x!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)))throw Error('INVALID_CANDIDATES');
const result={candidates:candidates.length,processed:0,failed:0,released:0};
for(const id of candidates){
 try{
  // One independent transaction per wallet, so a failure cannot roll back another wallet.
  const raw=query("SELECT mwd_pickup_private.expire_mwd_wallet_holds_v1('"+id+"'::uuid,50) WHERE current_database()='mwd_install_fixture'");
  if(!/^\d+$/.test(raw)||Number(raw)>50)throw Error('INVALID_EXPIRY_RESULT');
  result.processed++;result.released+=Number(raw);
 }catch{result.failed++;}
}
// No wallet identifiers, credentials, or raw database errors in logs.
console.log(JSON.stringify(result));
if(result.failed)process.exitCode=1;
