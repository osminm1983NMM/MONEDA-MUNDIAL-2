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
  if(!st.isDirectory() || (st.mode & 0o077)!==0) throw Error('Private directory required (0700)');
  return real;
}
function inspect(dir,name,readJson=false) {
  const file=path.join(dir,name);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try {
    const a=fs.fstatSync(fd,{bigint:true});
    if(!a.isFile() || (a.mode & 0o077n)!==0n || a.nlink!==1n || a.size<=0n || a.size>BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Invalid or non-private backup file');
    if(readJson && a.size>8388608n) throw Error('Snapshot or manifest exceeds limit');
    const hash=crypto.createHash('sha256'), chunks=[], buf=Buffer.alloc(65536);
    let total=0;
    for(;;) {
      const n=fs.readSync(fd,buf,0,buf.length,null);
      if(!n) break;
      const bytes=buf.subarray(0,n);
      hash.update(bytes); total+=n;
      if(readJson) {
        if(total>8388608) throw Error('JSON exceeds limit');
        chunks.push(Buffer.from(bytes));
      }
    }
    const b=fs.fstatSync(fd,{bigint:true}), c=fs.lstatSync(file,{bigint:true});
    if(BigInt(total)!==a.size || ['size','mtimeNs','ctimeNs','ino','dev','mode','nlink'].some(k=>a[k]!==b[k] || b[k]!==c[k])) throw Error('Backup file changed while inspecting');
    const result={bytes:total,sha256:hash.digest('hex')};
    if(readJson) result.json=JSON.parse(Buffer.concat(chunks).toString('utf8'));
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
function run(mode,input) {
  const dir=privateDirectory(input), manifest=path.join(dir,'manifest.json');
  const current=inventory(dir);
  if(mode==='seal') {
    fs.writeFileSync(manifest,JSON.stringify(current,null,2)+'\n',{flag:'wx',mode:0o600});
  } else if(mode==='verify') {
    const expected=inspect(dir,'manifest.json',true).json;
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
    const [mode,dir,...extra]=process.argv.slice(2);
    if(!['seal','verify'].includes(mode)||!dir||extra.length) throw Error('Usage: node verify-demo-backup.cjs seal|verify PRIVATE_DIR');
    const result=run(mode,dir);
    console.log('PASS: '+result.files+' private files inspected; restoration and provenance NOT established.');
  } catch { console.error('FAIL: backup package incomplete, insecure, altered or invalid. Inspect locally; no contents printed.'); process.exitCode=1; }
}
module.exports={run};
