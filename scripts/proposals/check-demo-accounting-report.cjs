// Manual only: node scripts/proposals/check-demo-accounting-report.cjs --execute-isolated <socket-directory> <port> <local-role>
// Requires a new PostgreSQL 17 database named mwd_accounting_report_fixture,
// marked MWD_DISPOSABLE_ACCOUNTING_REPORT_20261218, with no MWD schema.
// Never pass a hosted connection string. No network connection is permitted
// by this runner; psql uses only the explicitly supplied Unix socket.
'use strict';
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const [flag,socket,port,role,...extra]=process.argv.slice(2);
if(flag!=='--execute-isolated'||!socket||!path.isAbsolute(socket)||
   !/^\d{1,5}$/.test(port||'')||Number(port)<1||Number(port)>65535||
   !/^[a-z_][a-z0-9_]{0,62}$/.test(role||'')||extra.length)
 throw Error('EXPLICIT_LOCAL_FIXTURE_ARGUMENTS_REQUIRED');
if(!fs.statSync(path.join(socket,'.s.PGSQL.'+port)).isSocket())
 throw Error('LOCAL_POSTGRES_SOCKET_REQUIRED');
const root=path.resolve(__dirname,'../..');
const args=['-X','-w','-q','--csv','-v','ON_ERROR_STOP=1',
 '-h',socket,'-p',port,'-U',role,'-d','mwd_accounting_report_fixture'];
function sql(more){
 const r=spawnSync('psql',[...args,...more],{
  cwd:root,encoding:'utf8',timeout:40000,
  env:{PATH:process.env.PATH,PGCONNECT_TIMEOUT:'5',LC_ALL:'C'}
 });
 if(r.error||r.status!==0)throw Error(r.error?.message||r.stderr||'PSQL_FAILED');
 return r.stdout.trim();
}
const guard=`DO $guard$ BEGIN
 IF current_database()<>'mwd_accounting_report_fixture'
 OR current_setting('server_version_num')::int / 10000<>17
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_ACCOUNTING_REPORT_20261218'
 OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'FIXTURE_REQUIRED'; END IF;
END $guard$;`;
function mutate(statement){sql(['-c','BEGIN; '+guard+' '+statement+'; COMMIT;']);}
function report(){
 const raw=sql(['-c',guard,'-f','scripts/audit/demo-integrated-accounting-cut-20261216.sql']);
 const lines=raw.split(/\r?\n/);
 const header=lines.shift();
 if(header!=='control,inspected,issues,result')throw Error('REPORT_HEADER_INVALID');
 const map=new Map();
 for(const line of lines){
  const [name,inspected,issues,result,...rest]=line.split(',');
  if(rest.length||map.has(name)||!/^\d+$/.test(inspected||'')||!/^\d+$/.test(issues||''))
   throw Error('REPORT_ROW_INVALID');
  map.set(name,{result,issues:Number(issues)});
 }
 if(map.size!==18)throw Error('REPORT_CONTROL_COUNT_INVALID');
 return map;
}
function check(name,expected,overall){
 const r=report();
 for(const [key,value] of Object.entries(expected)){
  if(r.get(key)?.result!==value)throw Error(name+': unexpected '+key);
 }
 if(r.get('OVERALL_OBSERVED_DATA')?.result!==overall)throw Error(name+': overall mismatch');
 console.log('PASS '+name);
}
sql(['-f','scripts/proposals/demo-accounting-report-fixture.sql']);
check('baseline',{},'OBSERVED_DATA_PASS');
mutate('UPDATE mwd_swap_private.demo_conversions SET amount_out_micro=1989999 WHERE id=1');
check('quote identity mismatch',{conversion_quote_identity:'REVIEW_REQUIRED'},'NOT_CLEARED');
mutate('UPDATE mwd_swap_private.demo_conversions SET amount_out_micro=1990000 WHERE id=1');
mutate('INSERT INTO mwd_swap_private.demo_conversions SELECT 2,quote_id,user_id,from_asset,to_asset,amount_in_micro,amount_out_micro,fee_out_micro,stable_per_coin,settled_at FROM mwd_swap_private.demo_conversions WHERE id=1');
check('duplicate quote',{conversion_quote_uniqueness:'REVIEW_REQUIRED',executed_quote_reverse_coverage:'REVIEW_REQUIRED'},'NOT_CLEARED');
mutate('DELETE FROM mwd_swap_private.demo_conversions WHERE id=2');
mutate("INSERT INTO mwd_swap_private.demo_journal VALUES(999,'COIN',1)");
check('orphan journal',{conversion_journal_reverse_coverage:'REVIEW_REQUIRED'},'NOT_CLEARED');
mutate('DELETE FROM mwd_swap_private.demo_journal WHERE conversion_id=999');
mutate("UPDATE mwd_swap_private.demo_journal SET delta_micro=1000001 WHERE conversion_id=1 AND asset_code='COIN' AND delta_micro>0");
check('unbalanced journal',{conversion_journal:'REVIEW_REQUIRED'},'NOT_CLEARED');
mutate('DELETE FROM mwd_swap_private.demo_journal; DELETE FROM mwd_swap_private.demo_conversions; DELETE FROM mwd_swap_private.demo_quotes');
check('empty conversion evidence',{conversion_journal:'NO_EVIDENCE',conversion_quote_identity:'NO_EVIDENCE'},'NOT_CLEARED');
console.log('Six synthetic report scenarios passed. Fixture intentionally left disposable; no hosted RPC, RLS or balance acceptance.');
