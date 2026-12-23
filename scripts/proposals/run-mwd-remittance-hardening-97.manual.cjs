'use strict';
// Manual orchestration of eight synthetic suites. Requires explicit owner approval.
// Run only on a disposable, network-isolated checkout; does not enforce host isolation.
if(process.argv.length!==3||process.argv[2]!=='MWD_REMITTANCE_HARDENING_97_AUTHORIZED'){
  console.error('Explicit authorization required; no suites executed.');process.exit(2);
}
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const suites=[
 ['check-mwd-event-array-6',6,'MWD_EVENT_ARRAY_6_AUTHORIZED'],
 ['check-mwd-reconciliation-boundary-6',6,'MWD_RECONCILIATION_BOUNDARY_6_AUTHORIZED'],
 ['check-mwd-standalone-fixture-9',9,'MWD_STANDALONE_FIXTURE_9_AUTHORIZED'],
 ['check-mwd-remittance-lifecycle-24',24,'MWD_REMITTANCE_LIFECYCLE_24_AUTHORIZED'],
 ['check-mwd-complete-12',12,'MWD_COMPLETE_12_AUTHORIZED'],
 ['check-mwd-dual-16',16,'MWD_DUAL_16_AUTHORIZED'],
 ['check-mwd-payout-12',12,'MWD_PAYOUT_12_AUTHORIZED'],
 ['check-mwd-refund-12',12,'MWD_REFUND_12_AUTHORIZED']
];
if(suites.reduce((n,s)=>n+s[1],0)!==97)throw Error('suite inventory mismatch');
let completed=0;
for(const [name,count,token] of suites){
  console.log('START '+name+' ('+count+' planned cases)');
  const result=spawnSync(process.execPath,[path.join(__dirname,name+'.manual.cjs'),token],{
    cwd:__dirname,env:{LANG:'C',TZ:'UTC'},stdio:'inherit',timeout:60000,shell:false
  });
  if(result.error||result.status!==0||result.signal){
    console.error('BLOCKED '+name+'; completed suites: '+completed);process.exit(1);
  }
  completed++;
}
console.log('PASS 8 synthetic suites (97 inventoried cases); no APK, hosted service or real-money acceptance.');
