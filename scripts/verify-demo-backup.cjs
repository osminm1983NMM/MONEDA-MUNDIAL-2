'use strict';
// Offline POSIX-only integrity tool; never export, upload, or restore a database.
// A local manifest is not authenticated provenance. Keep an independent trusted copy.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {validateSnapshot} = require('./compare-demo-restore.cjs');
const names = Object.freeze(['roles.sql','schema.sql','data.sql','source.json']);
function inside(root, candidate) {
  const rel=path.relative(root,candidate);
  return rel==='' || (!path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep));
}
function privateDirectory(dir) {
  if(process.platform==='win32') throw Error('POSIX private file permissions required');
  const real=fs.realpathSync(dir), root=fs.realpathSync(path.join(__dirname,'..'));
  if(inside(root,real)) throw Error('Backup must remain outside repository');
  const st=fs.statSync(real);
  if(!st.isDirectory() || st.uid!==process.getuid() || (st.mode & 0o777)!==0o700) throw Error('Private directory required (0700)');
  return real;
}
function inspect(dir,name,readJson=false) {
  const file=path.join(dir,name);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try {
    const a=fs.fstatSync(fd,{bigint:true});
    if(!a.isFile() || a.uid!==BigInt(process.getuid()) || (a.mode & 0o777n)!==0o600n || a.nlink!==1n || a.size<=0n || a.size>BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Invalid or non-private backup file');
    if(readJson && a.size>8388608n) throw Error('Snapshot or manifest exceeds limit');
    const hash=crypto.createHash('sha256'), chunks=[], buf=Buffer.alloc(65536);
    let total=0;
    for(;;) {
      const n=fs.readSync(fd,buf,0,buf.length,null);
      if(!n) break;
      const bytes=buf.subarray(0,n);
      total+=n;
      if(BigInt(total)>a.size) throw Error('Backup file grew while inspecting');
      hash.update(bytes);
      if(readJson) {
        if(total>8388608) throw Error('JSON exceeds limit');
        chunks.push(Buffer.from(bytes));
      }
    }
    const b=fs.fstatSync(fd,{bigint:true}), c=fs.lstatSync(file,{bigint:true});
    if(BigInt(total)!==a.size || ['size','mtimeNs','ctimeNs','ino','dev','mode','nlink'].some(k=>a[k]!==b[k] || b[k]!==c[k])) throw Error('Backup file changed while inspecting');
    const result={bytes:total,sha256:hash.digest('hex')};
    if(readJson) result.json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    return result;
  } finally { fs.closeSync(fd); }
}
function inventory(dir) {
  const files={};
  for(const name of names) {
    const {json,...record}=inspect(dir,name,name==='source.json');
    files[name]=record;
    if(name==='source.json') {
      validateSnapshot(json);
      if(json.environment!=='source') throw Error('Source snapshot required');
    }
  }
  return {version:1,files};
}
function run(mode,input,trustedInput) {
  const dir=privateDirectory(input), manifest=path.join(dir,'manifest.json');
  const current=inventory(dir);
  if(mode==='seal') {
    fs.writeFileSync(manifest,JSON.stringify(current,null,2)+'\n',{flag:'wx',mode:0o600});
  } else if(mode==='verify'||mode==='verify-trusted') {
    const local=inspect(dir,'manifest.json',true);
    if(mode==='verify-trusted') {
      if(!trustedInput) throw Error('Independent trusted manifest directory required');
      const trusted=privateDirectory(trustedInput);
      const a=fs.statSync(dir), b=fs.statSync(trusted);
      if(a.dev===b.dev && a.ino===b.ino) throw Error('Distinct trusted manifest directory required');
      const saved=inspect(trusted,'manifest.json',true);
      if(local.bytes!==saved.bytes || local.sha256!==saved.sha256) throw Error('Trusted manifest mismatch');
    }
    const expected=local.json;
    if(!expected || expected.version!==1 || !expected.files || Object.keys(expected.files).length!==names.length) throw Error('Invalid manifest');
    for(const name of names) {
      const a=expected.files[name], b=current.files[name];
      if(!a || a.bytes!==b.bytes || a.sha256!==b.sha256) throw Error('Backup integrity mismatch: '+name);
    }
  } else throw Error('Invalid mode');
  return {files:names.length};
}
if(require.main===module) {
  try {
    const [mode,dir,trusted,...extra]=process.argv.slice(2);
    if(!['seal','verify','verify-trusted'].includes(mode)||!dir||extra.length||(mode==='verify-trusted'?!trusted:!!trusted)) throw Error('Usage: node verify-demo-backup.cjs seal|verify PRIVATE_DIR or verify-trusted PRIVATE_DIR TRUSTED_MANIFEST_DIR');
    if(process.env.CODESPACES==='true'||process.env.GITHUB_ACTIONS==='true') throw Error('Cloud environment: synthetic checks only');
    const result=run(mode,dir,trusted);
    console.log('PASS: '+result.files+' private files inspected; restoration and provenance NOT established.');
    if(mode==='verify-trusted') console.log('Trusted manifest bytes match; independent custody must be confirmed by operator.');
  } catch { console.error('FAIL: backup package incomplete, insecure, altered or invalid. Inspect locally; no contents printed.'); process.exitCode=1; }
}
module.exports={run};
