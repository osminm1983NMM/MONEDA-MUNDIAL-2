#!/usr/bin/env node
'use strict';
// INACTIVE: exact-lock registry metadata diagnostic only. No install, audit,
// package rewrite, application import, APK, or Supabase. Separate authorization
// and an independently pinned disposable launcher required before execution.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const AUTH = 'MWD_DEPENDENCY_REGISTRY_METADATA_AUTHORIZED';
const LOCK = 'ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76';
const PACKAGE = '0c1e8693590d1c3dc5208d15571f6bbe35647cc4';
const SOURCE = '97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0';
const registry = 'https://registry.npmjs.org';
const groups = [
  { name: 'glob', floor: '15.0.14', major: 15, note: 'cross-major from 14; compatibility needs separate verification' },
  { name: 'js-yaml', floor: '3.15.3', major: 3 },
  { name: 'js-yaml', floor: '4.3.3', major: 4 },
  { name: 'ws', floor: '6.2.9', major: 6 },
  { name: 'ws', floor: '7.5.16', major: 7 },
  { name: 'ws', floor: '8.23.4', major: 8 },
];
function check(ok, message) { if (!ok) throw new Error(message); }
function blob(p) {
  const bytes = fs.readFileSync(p);
  return crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
function git(...args) { return execFileSync('git', args, {encoding:'utf8'}).trim(); }
function tuple(v) {
  check(/^\d+\.\d+\.\d+$/.test(v), 'Invalid stable version');
  return v.split('.').map(Number);
}
function compare(a,b) {
  const x = tuple(a), y = tuple(b);
  for (let i=0;i<3;i++) if(x[i]!==y[i]) return x[i]-y[i];
  return 0;
}
function main() {
  check(process.argv.length===3 && process.argv[2]===AUTH, 'Separate metadata approval required');
  check(process.env.GITHUB_ACTIONS==='true' && process.env.RUNNER_ENVIRONMENT==='github-hosted'
        && process.getuid?.()!==0, 'Disposable hosted runner required');
  const root=fs.realpathSync(process.cwd());
  const temp=fs.realpathSync(process.env.RUNNER_TEMP || '/nonexistent');
  check(root.startsWith(temp+path.sep) && git('rev-parse','HEAD')===SOURCE
    && git('rev-parse','--show-toplevel')===root && git('remote')===''
    && git('status','--porcelain','--untracked-files=all')==='', 'Exact clean detached source required');
  check(blob('package-lock.json')===LOCK && blob('package.json')===PACKAGE, 'Input changed');
  const home=fs.mkdtempSync(path.join(temp,'mwd-registry-home-'));
  const env={PATH:process.env.PATH,HOME:home,CI:'1',LC_ALL:'C',npm_config_registry:registry,npm_config_ignore_scripts:'true',npm_config_audit:'false',npm_config_fund:'false'};
  const query=(...args)=>JSON.parse(execFileSync('npm',['view',...args,'--json','--registry='+registry],{cwd:home,env,encoding:'utf8',timeout:45000,maxBuffer:2_000_000}));
  const versions=new Map(), report=[];
  try {
    for(const g of groups) {
      if(!versions.has(g.name)) {
        const result=query(g.name,'versions');
        check(Array.isArray(result) && result.every(v=>typeof v==='string'),'Registry version response unexpected');
        versions.set(g.name,result);
      }
      const eligible=versions.get(g.name).filter(v=>/^\d+\.\d+\.\d+$/.test(v)&&tuple(v)[0]===g.major&&compare(v,g.floor)>=0).sort(compare);
      const candidate=eligible[0]||null;
      const metadata=candidate?query(g.name+'@'+candidate,'version','engines','dependencies','peerDependencies','dist.integrity','deprecated'):null;
      if(candidate)check(metadata?.version===candidate && typeof metadata['dist.integrity']==='string','Exact candidate metadata unproven');
      report.push({name:g.name,major:g.major,observedRangeFloor:g.floor,candidate,metadata,note:g.note||null});
    }
    check(blob('package-lock.json')===LOCK && blob('package.json')===PACKAGE && git('status','--porcelain','--untracked-files=all')==='', 'Input changed');
    console.log(JSON.stringify({status:'MWD_REGISTRY_METADATA_ONLY',source:SOURCE,lock:LOCK,
      groups:report,installInvoked:false,auditInvoked:false,apkBuilt:false,securityVerified:false,productionReady:false}));
  } finally { fs.rmSync(home,{recursive:true,force:true}); }
}
try { main(); } catch (error) {
  console.error(JSON.stringify({status:'MWD_REGISTRY_METADATA_BLOCKED',reason:String(error.message).slice(0,150)}));
  process.exitCode=2;
}
