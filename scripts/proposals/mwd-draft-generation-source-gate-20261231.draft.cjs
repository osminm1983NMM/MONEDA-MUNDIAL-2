#!/usr/bin/env node
'use strict';
// DRAFT source-only guard for the validated local draft-generation proposal.
// No import/require of application modules; no tests/build.
// Must be explicitly invoked after separate future-candidate authorization.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const manifestPath='scripts/proposals/mwd-draft-generation-source-manifest-20261231.draft.json';
const manifestBlob='e7d38e0d1a797eace241fd1a499182ac304871df';
const approvedExternal=Object.freeze(['react','react-native','react-native-safe-area-context']);
const blockedPermissions=['INTERNET','ACCESS_NETWORK_STATE','USE_BIOMETRIC','USE_FINGERPRINT',
 'SYSTEM_ALERT_WINDOW','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','RECORD_AUDIO','CAMERA',
 'READ_CONTACTS','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION'].map(x=>'android.permission.'+x);
const extensions=['.js','.jsx','.cjs','.mjs','.ts','.tsx','.json'];
function requireCondition(ok,message){if(!ok)throw Error(message||'future source gate mismatch');}
function git(...args){return execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
function bytes(rel){
 requireCondition(typeof rel==='string'&&rel.length>0&&!rel.includes('\\')&&!path.isAbsolute(rel),'invalid relative path');
 const absolute=path.resolve(root,rel);
 requireCondition(absolute.startsWith(root+path.sep)&&fs.realpathSync(absolute)===absolute&&fs.lstatSync(absolute).isFile(),'unexpected source path');
 return fs.readFileSync(absolute);
}
function blob(payload){return crypto.createHash('sha1').update('blob '+payload.length+'\0').update(payload).digest('hex');}
function exactList(a,b){return Array.isArray(a)&&Array.isArray(b)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());}
function candidateFiles(spec){
 const ext=path.posix.extname(spec);
 const explicit=extensions.includes(ext),stem=explicit?spec.slice(0,-ext.length):spec;
 const files=new Set(explicit?[spec]:extensions.map(e=>stem+e));
 // Refuse platform or extension shadowing rather than infer Metro resolution.
 for(const e of extensions){
  files.add(stem+'.android'+e);files.add(stem+'.native'+e);files.add(stem+'.ios'+e);
  if(explicit)files.add(stem+e);
  files.add(stem+'/index'+e);files.add(stem+'/index.android'+e);files.add(stem+'/index.native'+e);
 }
 return [...files].filter(rel=>fs.existsSync(path.resolve(root,rel)));
}
function resolveRelative(from,spec,pins){
 const normalized=path.posix.normalize(path.posix.join(path.posix.dirname(from),spec));
 requireCondition(!normalized.startsWith('../')&&!normalized.startsWith('/')&&normalized!=='.','dependency escaped root');
 const candidates=candidateFiles(normalized);
 requireCondition(candidates.length===1&&Object.hasOwn(pins,candidates[0]),'ambiguous or unpinned local dependency: '+normalized);
 return candidates[0];
}
function importSpecs(source){
 // Exact blob pins are primary. This conservative static scan is supplemental,
 // not a JavaScript parser or an assertion about arbitrary future code.
 requireCondition(!/\b(?:import|fetch|XMLHttpRequest|WebSocket|eval|Function)\s*\(/.test(source),'dynamic or connected API reference');
 const specs=[];
 for(const m of source.matchAll(/(?:^|\n)\s*(?:import|export)\s+[^;\n]*?\s+from\s*['"]([^'"]+)['"]/g))specs.push(m[1]);
 for(const m of source.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g))specs.push(m[1]);
 const literal=[...source.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g)];
 requireCondition([...source.matchAll(/\brequire\s*\(/g)].length===literal.length,'unreviewed require form');
 specs.push(...literal.map(m=>m[1]));
 return [...new Set(specs)];
}
function main(){
 requireCondition(process.argv.length===3&&process.argv[2]==='MWD_DRAFT_GENERATION_SOURCE_GATE_AUTHORIZED','explicit future source authorization required');
 requireCondition(process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.getuid?.()!==0,'disposable hosted runner required');
 requireCondition(fs.realpathSync(process.cwd())===root&&git('rev-parse','--show-toplevel')===root&&git('remote')===''&&git('status','--porcelain','--untracked-files=all')==='','disposable clean detached clone required');
 requireCondition(!fs.existsSync(path.join(root,'android'))&&!fs.existsSync(path.join(root,'ios')),'native tree unexpectedly present');
 for(const name of fs.readdirSync(root)){
  requireCondition(!/^(?:(?:app|metro|babel|react-native)\.config(?:\.|$)|\.babelrc(?:\.|$)|\.env(?:\.(?:local|development|production|test)(?:\.local)?)?$)/.test(name),'unreviewed executable/environment configuration');
 }
 const raw=bytes(manifestPath);
 requireCondition(blob(raw)===manifestBlob,'manifest blob mismatch');
 const m=JSON.parse(raw.toString('utf8'));
 requireCondition(m.schema==='MWD_DRAFT_GENERATION_OFFLINE_SOURCE_PINS_V1'&&m.entry==='App.js'&&m.productionReady===false&&m.compileAuthorized===false,'invalid manifest boundary');
 requireCondition(Object.keys(m.sourcePins).length===43&&Object.keys(m.configPins).length===4&&Object.keys(m.toolPins).length===3&&Object.keys(m.validationPins).length===5&&Object.keys(m.syntheticEvidencePins).length===4,'pin counts mismatch');
 requireCondition(exactList(m.externalImports,approvedExternal)&&exactList(Object.keys(m.graph),Object.keys(m.sourcePins)),'dependency graph mismatch');
 const all={...m.sourcePins,...m.configPins,...m.toolPins,...m.validationPins,...m.syntheticEvidencePins};
 requireCondition(Object.keys(all).length===59,'pin path overlap');
 for(const [file,pin] of Object.entries(all)){
  requireCondition(/^[a-f0-9]{40}$/.test(pin)&&blob(bytes(file))===pin,'pinned file changed: '+file);
 }
 const config=JSON.parse(bytes('app.json').toString('utf8')).expo;
 const pkg=JSON.parse(bytes('package.json').toString('utf8'));
 requireCondition(pkg.main==='node_modules/expo/AppEntry.js'&&config.android.package==='com.monedamundial.app.reconcilelab'&&
  config.android.allowBackup===false&&Array.isArray(config.android.blockedPermissions)&&
  blockedPermissions.every(p=>config.android.blockedPermissions.includes(p))&&config.plugins===undefined&&config.android.permissions===undefined,'offline app config mismatch');
 requireCondition(exactList(candidateFiles('App.js'),['App.js']),'app entry shadowed');
 const seen=new Set(),external=new Set(),todo=[m.entry];
 while(todo.length){
  const file=todo.pop();
  if(seen.has(file))continue;
  seen.add(file);
  const refs=importSpecs(bytes(file).toString('utf8')),deps=[];
  for(const spec of refs){
   if(spec.startsWith('.')){
    deps.push(resolveRelative(file,spec,m.sourcePins));
   }else{
    requireCondition(approvedExternal.includes(spec),'external dependency not allowed');
    external.add(spec);
   }
  }
  requireCondition(exactList([...new Set(deps)],m.graph[file]),'graph changed: '+file);
  todo.push(...deps);
 }
 requireCondition(exactList([...seen],Object.keys(m.sourcePins))&&exactList([...external],approvedExternal),'reachable dependency mismatch');
 const plans=m.runtimeCasePlan;
 requireCondition(plans.frozenRegression===25&&plans.futureRemittanceReview===7&&plans.futurePayNexusIntelligence===10&&plans.futureDigitalAsset===9&&plans.draftGenerationUi===2,'future validation plan mismatch');
 const evidence=m.historicalSyntheticEvidence;
 requireCondition(m.reviewedSourceCommit==='1c7c76354e3d1c4cda0cc779e5e8298221a61208'&&m.evidenceCommit==='08d5452367ac187942a77e0f3332bd8695fc5c42'&&evidence.orders===12&&evidence.receipts===12&&evidence.draftGeneration===8&&evidence.runtimeVerified===false,'historical evidence metadata mismatch');
 const counts=[
  ['scripts/proposals/mwd-six-pillar-host-runtime.draft.py',25,/^\s*result\("/gm],
  ['scripts/proposals/mwd-future-remittance-review-ui-checks.draft.py',7,/^\s*ui\.result\("/gm],
  ['scripts/proposals/mwd-interactive-pillar-ui-cases.draft.py',10,/^\s*ui\.result\("/gm],
  ['scripts/proposals/mwd-asset-scenario-ui-cases.draft.py',9,/^\s*ui\.result\("/gm],
  ['scripts/proposals/mwd-remittance-draft-generation-ui-cases-20261231.draft.py',2,/^\s*ui\.result\("/gm]
 ];
 for(const [file,n,pattern] of counts)requireCondition([...bytes(file).toString('utf8').matchAll(pattern)].length===n,'draft case count mismatch');
 console.log(JSON.stringify({status:'MWD_DRAFT_GENERATION_PINNED_SOURCE_READY',sourceFiles:seen.size,pinnedFiles:Object.keys(all).length,
  plannedUiCases:53,historicalSyntheticCases:32,financialTestsExecuted:0,apkBuilt:false,runtimeVerified:false,productionReady:false}));
}
try{main();}catch(error){
 console.error(JSON.stringify({status:'MWD_DRAFT_GENERATION_SOURCE_GATE_BLOCKED',reason:String(error.message).slice(0,180),financialTestsExecuted:0,apkBuilt:false,runtimeVerified:false}));
 process.exitCode=2;
}
