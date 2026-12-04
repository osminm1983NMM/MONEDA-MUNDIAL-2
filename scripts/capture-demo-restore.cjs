'use strict';
const {validateSnapshot}=require('./compare-demo-restore.cjs');
// Local operator tool. Read-only, one repeatable-read transaction per capture.
// Keep snapshots outside Git. Use configured PostgreSQL service definitions and local credential store.
// A common recovery-point label is not proof of a shared snapshot: freeze writes during source export.
function inventoryGuard(expected) {
  if(!Array.isArray(expected)||expected.length!==42||new Set(expected).size!==42||expected.some(t=>!(/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(t)))) throw Error('Invalid expected inventory');
  const names=[...expected].sort().map(t=>"'"+t+"'").join(',');
  return "DO $mwd$ BEGIN IF EXISTS (SELECT 1 FROM (SELECT n.nspname||'.'||c.relname AS name FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE (n.nspname='public' OR left(n.nspname,4)='mwd_') AND c.relkind IN ('r','p','f') EXCEPT SELECT unnest(ARRAY["+names+"]::text[])) AS unexpected) THEN RAISE EXCEPTION 'Unexpected application table; update reviewed inventory before capture'; END IF; END $mwd$;\n";
}
function buildSql(scripts,expected) {
  const names=['structure','data','security'];
  return 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSET LOCAL search_path = pg_catalog;\nSET LOCAL timezone = \'UTC\';\nSET LOCAL datestyle = \'ISO, YMD\';\nSET LOCAL intervalstyle = \'iso_8601\';\nSET LOCAL extra_float_digits = 3;\nSET LOCAL bytea_output = \'hex\';\nSET LOCAL row_security = off;\n'+inventoryGuard(expected)+names.map(n=>{
    const s=scripts[n];
    if((s.match(/^BEGIN (?:ISOLATION LEVEL REPEATABLE READ )?READ ONLY;$/gm)||[]).length!==1 || !/\nCOMMIT;\s*$/.test(s)) throw Error('Unexpected SQL wrapper');
    const body=s.replace(/^BEGIN (?:ISOLATION LEVEL REPEATABLE READ )?READ ONLY;\r?$/m,'').replace(/\nCOMMIT;\s*$/,'');
    return '\\echo MWD_SECTION_'+n+'\n'+body+'\n';
  }).join('')+'\\echo MWD_SECTION_end\nCOMMIT;\n';
}
function parse(raw,expected) {
  const headers={structure:'schema_name,kind,object_count,comparison_digest',data:'table_name,row_count,comparison_digest',security:'category,item,object_count,issues,comparison_digest'};
  const sections={structure:[],data:[],security:[]};
  const order=['structure','data','security','end'];
  let next=0, current=null, header=false;
  const num=x=>{if(!/^(0|[1-9][0-9]*)$/.test(x)||!Number.isSafeInteger(Number(x)))throw Error('Invalid count');return Number(x);};
  for(const line of raw.split(/\r?\n/)){
    if(!line)continue;
    if(line.startsWith('MWD_SECTION_')){
      if(current&&current!=='end'&&!header)throw Error('Missing header');
      current=line.slice(12);
      if(current!==order[next++])throw Error('Unexpected result section');
      header=false;continue;
    }
    if(!current||current==='end')throw Error('Unexpected result output');
    if(!header){if(line!==headers[current])throw Error('Unexpected result header');header=true;continue;}
    const v=line.split(',');
    if(current==='structure'){
      if(v.length!==4||!(/^[a-z_][a-z0-9_]*$/.test(v[0])&&/^[a-z_]+$/.test(v[1])&&/^[a-f0-9]{32}$/.test(v[3])))throw Error('Malformed structure row');
      sections.structure.push({schema_name:v[0],kind:v[1],object_count:num(v[2]),comparison_digest:v[3]});
    }else if(current==='data'){
      if(v.length!==3||!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(v[0])||!/^[a-f0-9]{64}$/.test(v[2]))throw Error('Malformed data row');
      sections.data.push({table_name:v[0],row_count:num(v[1]),comparison_digest:v[2]});
    }else{
      if(v.length!==5||!/^[a-z_]+$/.test(v[0])||!/^[a-z_]+$/.test(v[1])||!(v[4]===''||/^[a-f0-9]{64}$/.test(v[4])))throw Error('Malformed security row');
      sections.security.push({category:v[0],item:v[1],object_count:num(v[2]),issues:v[3]===''?null:num(v[3]),comparison_digest:v[4]||null});
    }
  }
  if(next!==4||sections.structure.length===0||sections.security.length!==12||expected.length!==42||new Set(expected).size!==42||JSON.stringify(sections.data.map(x=>x.table_name).sort())!==JSON.stringify([...expected].sort()))throw Error('Incomplete result inventory');
  return sections;
}
function makeSnapshot(environment,recoveryPoint,captureSqlSha256,sections){
  const snapshot={contractVersion:4,captureSqlSha256,environment,recoveryPoint,...sections};
  validateSnapshot(snapshot);
  return snapshot;
}
// Fail before connecting if a private capture cannot be stored safely.
function privateOutput(output,root) {
  const fs=require('node:fs'), path=require('node:path');
  if(typeof process.getuid!=='function') throw Error('POSIX private output required');
  const parent=fs.realpathSync(path.dirname(path.resolve(output)));
  const relative=path.relative(fs.realpathSync(root),parent);
  if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))) throw Error('Output must be outside repository');
  const st=fs.statSync(parent);
  if(!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o777)!==0o700) throw Error('Output directory must be owned by operator and have mode 0700');
  const file=path.join(parent,path.basename(output));
  if(fs.existsSync(file)) throw Error('Output already exists; never overwrite a capture');
  // lstat also detects a dangling symlink.
  try { fs.lstatSync(file); throw Error('Output already exists; never overwrite a capture'); }
  catch(e) { if(e.code!=='ENOENT') throw e; }
  return file;
}
function selfTest(){
 const h='a'.repeat(64), tables=Array.from({length:42},(_,i)=>'public.fixture_'+i);
 const raw='MWD_SECTION_structure\nschema_name,kind,object_count,comparison_digest\npublic,relation,6,'+h.slice(0,32)+'\nMWD_SECTION_data\ntable_name,row_count,comparison_digest\n'+tables.map(t=>t+',1,'+h).join('\n')+'\nMWD_SECTION_security\ncategory,item,object_count,issues,comparison_digest\n'+Array.from({length:12},(_,i)=>'integrity,fixture,1,0,'+h).join('\n')+'\nMWD_SECTION_end\n';
 let checks=0;
 function assert(v){if(!v)throw Error('Self-test failed');checks++;}
 function rejects(s,e=tables){try{parse(s,e);}catch{return true;}return false;}
 assert(parse(raw,tables).data.length===42);
 assert(rejects(raw.replace('MWD_SECTION_end','')));
 assert(rejects(raw.replace(tables[0]+',1,',tables[1]+',1,')));
 assert(rejects(raw.replace(tables[0]+',1,',tables[0]+',-1,')));
 assert(rejects(raw.replace('schema_name,kind','invalid,kind')));
 assert(rejects(raw,tables.slice(1)));
 assert(rejects(raw.replace('MWD_SECTION_data','MWD_SECTION_security')));
 const fixture='BEGIN READ ONLY;\nSELECT 1;\nCOMMIT;\n';
 const sql=buildSql({structure:fixture,data:fixture,security:fixture},tables);
 assert((sql.match(/^BEGIN /gm)||[]).length===1&&(sql.match(/^COMMIT;/gm)||[]).length===1);
 assert(sql.includes('SET LOCAL row_security = off;')&&sql.includes('Unexpected application table'));
 let incompleteRejected=false;
 try{makeSnapshot('source','fixture',h,parse(raw,tables));}catch{incompleteRejected=true;}
 assert(incompleteRejected);
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-private-output-'));
 try {
   const root=path.join(tmp,'repo'), priv=path.join(tmp,'private'), shared=path.join(tmp,'shared');
   fs.mkdirSync(root,{mode:0o700});fs.mkdirSync(priv,{mode:0o700});fs.mkdirSync(shared,{mode:0o755});fs.chmodSync(shared,0o755);
   const dest=path.join(priv,'source.json');
   function bad(p){try{privateOutput(p,root);return false;}catch{return true;}}
   assert(privateOutput(dest,root)===dest);
   assert(bad(path.join(root,'source.json')));
   assert(bad(path.join(shared,'source.json')));
   fs.writeFileSync(dest,'fixture',{mode:0o600});assert(bad(dest));
   const link=path.join(priv,'link.json');fs.symlinkSync(path.join(priv,'missing.json'),link);assert(bad(link));
 } finally {fs.rmSync(tmp,{recursive:true,force:true});}
 // CLI guard must precede private path handling and all psql invocations.
 const cp=require('node:child_process');
 for(const flag of ['CODESPACES','GITHUB_ACTIONS']){
   const env={...process.env,CODESPACES:'false',GITHUB_ACTIONS:'false',[flag]:'true',PATH:''};
   const denied=cp.spawnSync(process.execPath,[__filename,'source','synthetic','/nonexistent-mwd-private-output/capture.json'],{env,encoding:'utf8',timeout:5000});
   assert(!denied.error&&denied.status===1&&denied.stderr.includes('Cloud environment prohibited for private capture')&&denied.stdout==='');
   const restoreDenied=cp.spawnSync(process.execPath,[__filename,'isolated_restore','synthetic','/nonexistent-mwd-private-output/capture.json'],{env,encoding:'utf8',timeout:5000});
   assert(!restoreDenied.error&&restoreDenied.status===1&&restoreDenied.stderr.includes('Cloud environment prohibited for private capture')&&restoreDenied.stdout==='');
 }
 return checks;
}
if(require.main===module){try{
 const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--self-test'){console.log('PASS '+selfTest()+' synthetic checks');}
 else{
  const [environment,recoveryPoint,output]=args;
  if(args.length!==3||!['source','isolated_restore'].includes(environment)||!recoveryPoint||!output)throw Error('Usage: node capture-demo-restore.cjs source|isolated_restore recovery-point private-output.json');
  if(process.env.CODESPACES==='true'||process.env.GITHUB_ACTIONS==='true')throw Error('Cloud environment prohibited for private capture');
  const root=fs.realpathSync(path.join(__dirname,'..'));
  const destination=privateOutput(output,root);
  const scripts=Object.fromEntries(['structure','data','security'].map(n=>[n,fs.readFileSync(path.join(__dirname,'audit','demo-restore-'+n+'-comparison.sql'),'utf8')]));
  const expected=[...scripts.data.matchAll(/SELECT '([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)' AS table_name/g)].map(m=>m[1]);
  const service=environment==='source'?'mwd_demo_source':'mwd_demo_isolated_restore';
  const sql=buildSql(scripts,expected);
  const captureSqlSha256=require('node:crypto').createHash('sha256').update(sql,'utf8').digest('hex');
  const r=cp.spawnSync('psql',['-X','-q','--csv','--no-password','-v','ON_ERROR_STOP=1','--dbname=service='+service],{input:sql,encoding:'utf8',maxBuffer:8*1024*1024,timeout:120000});
  if(r.error||r.status!==0)throw Error('psql capture failed; inspect connection and SQL privately');
  const snapshot=makeSnapshot(environment,recoveryPoint,captureSqlSha256,parse(r.stdout,expected));
  // Recheck immediately before exclusive creation; keep the station private.
  if(privateOutput(output,root)!==destination)throw Error('Output directory changed during capture');
  fs.writeFileSync(destination,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log('Capture complete; keep snapshot private. This is not a database backup.');
 }
}catch(e){console.error('FAIL: '+e.message);process.exitCode=1;}}
module.exports={buildSql,parse,selfTest};
