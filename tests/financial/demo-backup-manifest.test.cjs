'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {run}=require('../../scripts/verify-demo-backup.cjs');
const {EXPECTED_TABLES,EXPECTED_STRUCTURE}=require('../../scripts/compare-demo-restore.cjs');
function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-backup-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.chmodSync(dir,0o700);
  const h='a'.repeat(64);
  const snapshot={contractVersion:4,captureSqlSha256:h,environment:'source',recoveryPoint:'fixture',
    structure:Object.entries(EXPECTED_STRUCTURE).map(([key,object_count])=>{const [schema_name,kind]=key.split(':');return {schema_name,kind,object_count,comparison_digest:h.slice(0,32)};}),
    data:EXPECTED_TABLES.map(table_name=>({table_name,row_count:1,comparison_digest:h})),
    security:[...['auth_identities','auth_users','profile_owner_links','storage_objects','wallet_owner_links'].map(item=>({category:'integrity',item,object_count:1,issues:0,comparison_digest:h})),...['extension','relation_acl','routine_acl','schema_acl','sequence','trigger','view'].map(item=>({category:'metadata',item,object_count:1,issues:null,comparison_digest:h}))]};
  for(const name of ['roles.sql','schema.sql','data.sql'])fs.writeFileSync(path.join(dir,name),'-- synthetic fixture\n',{mode:0o600});
  fs.writeFileSync(path.join(dir,'source.json'),JSON.stringify(snapshot),{mode:0o600});
  return dir;
}
test('seal and verify; cannot overwrite manifest',t=>{const d=fixture(t);assert.equal(run('seal',d).files,4);assert.equal(run('verify',d).files,4);assert.throws(()=>run('seal',d));});
test('detect same-size corruption',t=>{const d=fixture(t);run('seal',d);fs.writeFileSync(path.join(d,'data.sql'),'-- corrupted fixture\n');assert.throws(()=>run('verify',d),/mismatch/);});
test('reject missing, empty, exposed and linked files',t=>{const d=fixture(t), f=path.join(d,'data.sql');fs.unlinkSync(f);assert.throws(()=>run('seal',d));fs.writeFileSync(f,'',{mode:0o600});assert.throws(()=>run('seal',d));fs.writeFileSync(f,'fixture');fs.chmodSync(f,0o644);assert.throws(()=>run('seal',d));fs.unlinkSync(f);fs.symlinkSync('schema.sql',f);assert.throws(()=>run('seal',d));fs.unlinkSync(f);fs.linkSync(path.join(d,'schema.sql'),f);assert.throws(()=>run('seal',d));});
test('reject invalid source capture and public directory',t=>{const d=fixture(t);fs.writeFileSync(path.join(d,'source.json'),'{}');assert.throws(()=>run('seal',d));fs.chmodSync(d,0o755);assert.throws(()=>run('seal',d),/Private directory/);});
test('reject malformed manifest',t=>{const d=fixture(t);run('seal',d);fs.writeFileSync(path.join(d,'manifest.json'),'{}');assert.throws(()=>run('verify',d));});

test('verify against a separately preserved trusted manifest; reject resealing',t=>{
  const d=fixture(t), trusted=fixture(t);
  run('seal',d);
  fs.copyFileSync(path.join(d,'manifest.json'),path.join(trusted,'manifest.json'));
  fs.chmodSync(path.join(trusted,'manifest.json'),0o600);
  assert.equal(run('verify-trusted',d,trusted).files,4);
  assert.throws(()=>run('verify-trusted',d,d),/Distinct/);
  assert.throws(()=>run('verify-trusted',d),/required/);
  fs.writeFileSync(path.join(d,'data.sql'),'-- altered fixture\n');
  fs.unlinkSync(path.join(d,'manifest.json'));run('seal',d);
  assert.equal(run('verify',d).files,4);
  assert.throws(()=>run('verify-trusted',d,trusted),/Trusted manifest mismatch/);
});
test('reject executable backup files and non-0700 directories',t=>{
  const d=fixture(t), f=path.join(d,'data.sql');
  fs.chmodSync(f,0o700);assert.throws(()=>run('seal',d));
  fs.chmodSync(f,0o600);fs.chmodSync(d,0o500);
  assert.throws(()=>run('seal',d),/Private directory/);
  fs.chmodSync(d,0o700);
});
