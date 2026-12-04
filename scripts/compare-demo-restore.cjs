'use strict';
// Offline comparator; snapshots contain private digests, never commit them.
// Labels and recovery points are operator assertions, not authenticated provenance.
// PASS is only equality of these controls, not proof of a backup or functional login.
// Exact inventory from demo-restore-data-comparison.sql; update both together.
const EXPECTED_TABLES = Object.freeze([
  'mwd_agents_private.demo_assignment_audit',
  'mwd_agents_private.demo_assignments',
  'mwd_core.countries',
  'mwd_core.country_currencies',
  'mwd_core.currencies',
  'mwd_core.payment_corridors',
  'mwd_finance_private.demo_fee_change_audit',
  'mwd_finance_private.demo_fee_routes',
  'mwd_finance_private.ledger_accounts',
  'mwd_finance_private.ledger_entries',
  'mwd_finance_private.ledger_transactions',
  'mwd_finance_private.world_country_catalog',
  'mwd_partners_private.change_audit',
  'mwd_partners_private.due_diligence_reviews',
  'mwd_partners_private.engagements',
  'mwd_partners_private.locations',
  'mwd_partners_private.partners',
  'mwd_pickup_private.demo_claim_attempts',
  'mwd_pickup_private.demo_mwd_reservations',
  'mwd_pickup_private.demo_order_events',
  'mwd_pickup_private.demo_orders',
  'mwd_planning.requirements',
  'mwd_remittance_demo_private.events',
  'mwd_remittance_demo_private.orders',
  'mwd_remittance_demo_private.payout_assignments',
  'mwd_remittance_demo_private.payout_events',
  'mwd_remittance_demo_private.pickup_code_attempts',
  'mwd_remittance_demo_private.pickup_code_events',
  'mwd_remittance_demo_private.pickup_code_samples',
  'mwd_swap_private.demo_balances',
  'mwd_swap_private.demo_conversions',
  'mwd_swap_private.demo_journal',
  'mwd_swap_private.demo_policy_audit',
  'mwd_swap_private.demo_pool',
  'mwd_swap_private.demo_quotes',
  'mwd_swap_private.demo_rates',
  'public.mwd_admin_roles',
  'public.mwd_merchants',
  'public.mwd_operations',
  'public.mwd_payment_requests',
  'public.mwd_profiles',
  'public.mwd_wallets',
]);
// Reviewed DEMO catalog inventory (2026-12-02, read-only). Rebaseline on approved schema changes.
// Identical but incomplete source/restore snapshots must never pass.
const EXPECTED_STRUCTURE = Object.freeze({
  "mwd_agents_private:column": 16,
  "mwd_agents_private:constraint": 11,
  "mwd_agents_private:index": 5,
  "mwd_agents_private:relation": 3,
  "mwd_core:column": 20,
  "mwd_core:constraint": 17,
  "mwd_core:index": 9,
  "mwd_core:relation": 5,
  "mwd_finance_private:column": 87,
  "mwd_finance_private:constraint": 27,
  "mwd_finance_private:index": 10,
  "mwd_finance_private:relation": 15,
  "mwd_finance_private:routine": 9,
  "mwd_partners_private:column": 45,
  "mwd_partners_private:constraint": 35,
  "mwd_partners_private:index": 12,
  "mwd_partners_private:relation": 6,
  "mwd_partners_private:routine": 2,
  "mwd_pickup_private:column": 38,
  "mwd_pickup_private:constraint": 26,
  "mwd_pickup_private:index": 12,
  "mwd_pickup_private:relation": 7,
  "mwd_pickup_private:routine": 6,
  "mwd_planning:column": 6,
  "mwd_planning:constraint": 2,
  "mwd_planning:index": 1,
  "mwd_planning:relation": 1,
  "mwd_remittance_demo_private:column": 58,
  "mwd_remittance_demo_private:constraint": 53,
  "mwd_remittance_demo_private:index": 26,
  "mwd_remittance_demo_private:relation": 11,
  "mwd_remittance_demo_private:routine": 1,
  "mwd_swap_private:column": 53,
  "mwd_swap_private:constraint": 37,
  "mwd_swap_private:index": 12,
  "mwd_swap_private:relation": 9,
  "mwd_swap_private:routine": 2,
  "public:column": 30,
  "public:constraint": 30,
  "public:index": 11,
  "public:policy": 10,
  "public:relation": 6,
  "public:routine": 62
});
function validateSnapshot(snapshot) {
  const fail = message => { throw new Error(message); };
  const count = v => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  const hex = (v,n) => typeof v === 'string' && v.length === n && /^[0-9a-f]+$/.test(v);
  const checks = ['auth_identities','auth_users','profile_owner_links','storage_objects','wallet_owner_links'];
  const metadata = ['extension','relation_acl','routine_acl','schema_acl','sequence','trigger','view'];
  {
    if (!snapshot || typeof snapshot !== 'object' || snapshot.contractVersion !== 4 || !hex(snapshot.captureSqlSha256,64) || typeof snapshot.recoveryPoint !== 'string' || !snapshot.recoveryPoint.trim()) fail('Missing recovery point or incompatible capture contract (requires version 4 and SQL digest)');
    const out = new Map();
    function add(key, value) { if (out.has(key)) fail('Duplicate result key'); out.set(key, JSON.stringify(value)); }
    if (!Array.isArray(snapshot.structure) || snapshot.structure.length !== Object.keys(EXPECTED_STRUCTURE).length || !Array.isArray(snapshot.data) || snapshot.data.length !== EXPECTED_TABLES.length || !Array.isArray(snapshot.security) || snapshot.security.length !== 12) fail('Incomplete snapshot');
    for (const row of snapshot.structure) {
      if (!row || typeof row.schema_name !== 'string' || !['relation','column','constraint','index','routine','policy'].includes(row.kind) || !count(row.object_count) || row.object_count===0 || !hex(row.comparison_digest,32)) fail('Invalid structure row');
      const key = row.schema_name+':'+row.kind;
      if (!Object.hasOwn(EXPECTED_STRUCTURE,key) || row.object_count!==EXPECTED_STRUCTURE[key]) fail('Unexpected structural inventory; review baseline');
      add('structure:'+key,[row.object_count,row.comparison_digest]);
    }
    for (const key of Object.keys(EXPECTED_STRUCTURE)) if (!out.has('structure:'+key)) fail('Missing structural inventory');
    for (const row of snapshot.data) {
      if (!row || !EXPECTED_TABLES.includes(row.table_name) || !count(row.row_count) || !hex(row.comparison_digest,64)) fail('Invalid data row');
      add('data:'+row.table_name,[row.row_count,row.comparison_digest]);
    }
    for (const table of EXPECTED_TABLES) if (!out.has('data:'+table)) fail('Missing required table');
    for (const row of snapshot.security) {
      if (!row || !count(row.object_count)) fail('Invalid security row');
      if (row.category==='integrity' && checks.includes(row.item)) {
        if (row.issues!==0 || !hex(row.comparison_digest,64) || (row.item!=='storage_objects' && row.object_count===0)) fail('Integrity gate failed');
        add('integrity:'+row.item,[row.object_count,row.issues,row.comparison_digest]);
      } else if (row.category==='metadata' && metadata.includes(row.item) && row.issues===null && hex(row.comparison_digest,64) && row.object_count>0) {
        add('metadata:'+row.item,[row.object_count,row.comparison_digest]);
      } else fail('Invalid security result');
    }
    for (const name of checks) if (!out.has('integrity:'+name)) fail('Missing integrity check');
    for (const name of metadata) if (!out.has('metadata:'+name)) fail('Missing metadata check');
    return out;
  }
}
function compare(source, restored) {
  const fail = message => { throw new Error(message); };
  if (!source || !restored || source===restored || source.recoveryPoint!==restored.recoveryPoint || source.environment!=='source' || restored.environment!=='isolated_restore') fail('Distinct source and isolated restore at same declared recovery point required');
  const a=validateSnapshot(source), b=validateSnapshot(restored);
  if(source.captureSqlSha256!==restored.captureSqlSha256) fail('Different capture SQL; recapture both environments using the same revision');
  const keys=new Set([...a.keys(),...b.keys()]);
  const differences=[...keys].filter(k=>a.get(k)!==b.get(k)).sort();
  return {pass:differences.length===0,compared:keys.size,differences};
}
function selfTest(){
  const h='a'.repeat(64);
  const source={contractVersion:4,captureSqlSha256:h,environment:'source',recoveryPoint:'fixture-1',structure:Object.entries(EXPECTED_STRUCTURE).map(([key,object_count])=>{const [schema_name,kind]=key.split(':');return {schema_name,kind,object_count,comparison_digest:h.slice(0,32)};}),data:EXPECTED_TABLES.map(table_name=>({table_name,row_count:1,comparison_digest:h})),security:[...['auth_identities','auth_users','profile_owner_links','storage_objects','wallet_owner_links'].map(item=>({category:'integrity',item,object_count:item==='storage_objects'?0:1,issues:0,comparison_digest:h})),...['extension','relation_acl','routine_acl','schema_acl','sequence','trigger','view'].map(item=>({category:'metadata',item,object_count:1,issues:null,comparison_digest:h}))]};
  const fresh=()=>({...JSON.parse(JSON.stringify(source)),environment:'isolated_restore'});
  function assert(v){if(!v)throw Error('Self-test failed');}
  function rejected(mutate){const b=fresh();mutate(b);try{compare(source,b);}catch{return true;}return false;}
  assert(validateSnapshot(source).size===Object.keys(EXPECTED_STRUCTURE).length+EXPECTED_TABLES.length+12);
  assert(compare(source,fresh()).pass);
  let b=fresh();b.data.reverse();assert(compare(source,b).pass);
  b=fresh();b.data[0].comparison_digest='b'.repeat(64);assert(!compare(source,b).pass);
  b=fresh();b.data[0].row_count=2;assert(!compare(source,b).pass);
  assert(rejected(b=>b.data.pop()));
  assert(rejected(b=>b.data[1]=b.data[0]));
  assert(rejected(b=>b.security[0].issues=1));
  assert(rejected(b=>b.security.pop()));
  assert(rejected(b=>b.environment='source'));
  assert(rejected(b=>b.recoveryPoint='other'));
  assert(rejected(b=>b.structure=[]));
  assert(rejected(b=>b.data[0].comparison_digest=''));
  assert(rejected(b=>b.data[0].table_name='public.unexpected_table'));
  const substitutedSource=JSON.parse(JSON.stringify(source));
  const substitutedRestore=fresh();
  substitutedSource.data[0].table_name='public.unexpected_table';
  substitutedRestore.data[0].table_name='public.unexpected_table';
  let substitutionRejected=false;
  try{compare(substitutedSource,substitutedRestore);}catch{substitutionRejected=true;}
  assert(substitutionRejected);
  assert(rejected(b=>delete b.contractVersion));
  assert(rejected(b=>b.contractVersion=1));
  const oldSource={...source};delete oldSource.contractVersion;
  let oldRejected=false;try{compare(oldSource,fresh());}catch{oldRejected=true;}
  assert(oldRejected);
  assert(rejected(b=>delete b.captureSqlSha256));
  assert(rejected(b=>b.captureSqlSha256='b'.repeat(64)));
  assert(rejected(b=>b.contractVersion=2));
  const bothMissing = JSON.parse(JSON.stringify(source));
  const bothMissingRestore = fresh();
  bothMissing.structure.pop(); bothMissingRestore.structure.pop();
  let missingRejected=false;try{compare(bothMissing,bothMissingRestore);}catch{missingRejected=true;}
  assert(missingRejected);
  assert(rejected(b=>b.structure[0].object_count++));
  assert(rejected(b=>b.structure[0].schema_name='public_unexpected'));
  assert(rejected(b=>b.structure[1]=b.structure[0]));
  // Equal counts are not evidence of identical identities or storage metadata.
  for (const row of source.security.filter(x=>x.category==='integrity')) {
    const changed=fresh(); changed.security.find(x=>x.item===row.item).comparison_digest='b'.repeat(64);
    assert(!compare(source,changed).pass);
  }
  assert(rejected(b=>b.security[0].comparison_digest=null));
  assert(rejected(b=>b.contractVersion=3));
  return 32;
}
// Operational reader: capture artifacts are private even when compared offline.
// Synthetic callers can use compare() directly without opening private files.
function readPrivateSnapshot(input) {
  const fs=require('node:fs'), path=require('node:path');
  if(typeof process.getuid!=='function'||typeof fs.constants.O_NOFOLLOW!=='number'||typeof fs.constants.O_NONBLOCK!=='number') throw Error('POSIX private input required');
  const parent=fs.realpathSync(path.dirname(path.resolve(input)));
  const root=fs.realpathSync(path.join(__dirname,'..'));
  const relative=path.relative(root,parent);
  if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))) throw Error('Input must be outside repository');
  const dir=fs.statSync(parent);
  if(!dir.isDirectory()||dir.uid!==process.getuid()||(dir.mode&0o777)!==0o700) throw Error('Private input directory required');
  const fd=fs.openSync(path.join(parent,path.basename(input)),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try {
    const before=fs.fstatSync(fd,{bigint:true});
    const limit=1048576n;
    if(!before.isFile()||before.uid!==BigInt(process.getuid())||(before.mode&0o777n)!==0o600n||before.nlink!==1n||before.size<=0n||before.size>limit) throw Error('Private regular snapshot required');
    const bytes=Buffer.alloc(Number(before.size)+1);
    let n=0;
    while(n<bytes.length) {
      const read=fs.readSync(fd,bytes,n,bytes.length-n,null);
      if(read===0) break;
      n+=read;
    }
    const after=fs.fstatSync(fd,{bigint:true});
    if(BigInt(n)!==before.size||before.size!==after.size||before.mtimeNs!==after.mtimeNs||before.ctimeNs!==after.ctimeNs) throw Error('Snapshot changed during read');
    const snapshot=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));
    return {snapshot,dev:before.dev,ino:before.ino};
  } finally {fs.closeSync(fd);}
}
// Exercise only newly introduced filesystem and cloud guards with synthetic data.
// Never open operator snapshots or invoke PostgreSQL from this self-test.
function selfTestPrivateInputs(){
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-compare-input-'));
  let checks=0;
  function check(ok){if(!ok)throw Error('Private input self-test failed');checks++;}
  function rejects(file){try{readPrivateSnapshot(file);return false;}catch{return true;}}
  try{
    fs.chmodSync(root,0o700);
    const good=path.join(root,'snapshot.json');
    fs.writeFileSync(good,'{"fixture":true}',{mode:0o600});
    check(readPrivateSnapshot(good).snapshot.fixture===true);
    fs.chmodSync(good,0o644);check(rejects(good));fs.chmodSync(good,0o600);
    fs.chmodSync(root,0o755);check(rejects(good));fs.chmodSync(root,0o700);
    const symlink=path.join(root,'symlink.json');
    fs.symlinkSync(good,symlink);check(rejects(symlink));
    const hardlink=path.join(root,'hardlink.json');
    fs.linkSync(good,hardlink);check(rejects(hardlink)&&rejects(good));fs.unlinkSync(hardlink);
    const bad=path.join(root,'bad.json');
    fs.writeFileSync(bad,Buffer.from([0xff]),{mode:0o600});check(rejects(bad));
    fs.writeFileSync(bad,'{');check(rejects(bad));
    fs.writeFileSync(bad,'');check(rejects(bad));
    fs.truncateSync(bad,1048577);check(rejects(bad));
    check(rejects(root));check(rejects(path.join(root,'absent.json')));
    // Cloud guard must fail before touching either path, with no path disclosure.
    for(const variable of ['CODESPACES','GITHUB_ACTIONS']){
      const result=cp.spawnSync(process.execPath,[__filename,good,good],{env:{...process.env,CODESPACES:'false',GITHUB_ACTIONS:'false',[variable]:'true'},encoding:'utf8',timeout:5000});
      check(!result.error&&result.status===1&&result.stdout===''&&result.stderr==='FAIL: incomplete, insecure or incompatible private snapshot; inspect locally.\n');
    }
    const same=cp.spawnSync(process.execPath,[__filename,good,good],{env:{...process.env,CODESPACES:'false',GITHUB_ACTIONS:'false'},encoding:'utf8',timeout:5000});
    check(!same.error&&same.status===1&&same.stdout===''&&!same.stderr.includes(root));
    // Reusing the read descriptor identity must detect aliases to the same file.
    const a=readPrivateSnapshot(good),b=readPrivateSnapshot(good);
    check(a.dev===b.dev&&a.ino===b.ino);
    return checks;
  }finally{fs.rmSync(root,{recursive:true,force:true});}
}
if(require.main===module){
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--self-test'){
    try{console.log('PASS '+(selfTest()+selfTestPrivateInputs())+' synthetic checks');}
    catch{console.error('FAIL: synthetic checks');process.exitCode=1;}
  }else{
    try{
      if(args.length!==2)throw Error('Invalid arguments');
      if(process.env.CODESPACES==='true'||process.env.GITHUB_ACTIONS==='true')throw Error('Cloud environment: synthetic checks only');
      const [a,b]=args.map(readPrivateSnapshot);
      if(a.dev===b.dev&&a.ino===b.ino)throw Error('Distinct snapshots required');
      const r=compare(a.snapshot,b.snapshot);
      console.log(JSON.stringify(r,null,2));
      if(!r.pass)process.exitCode=1;
    }catch{console.error('FAIL: incomplete, insecure or incompatible private snapshot; inspect locally.');process.exitCode=1;}
  }
}
module.exports={compare,validateSnapshot,selfTest,EXPECTED_TABLES,EXPECTED_STRUCTURE};
