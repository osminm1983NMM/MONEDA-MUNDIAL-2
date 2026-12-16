'use strict';
// Explicit local service smoke run. No external endpoint or real credentials.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createLocalFinancialLab}=require('./identity-financial-local-service.draft.cjs');
function certificate(dir,name,host){
  const key=path.join(dir,name+'.key'),cert=path.join(dir,name+'.crt');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes',
    '-keyout',key,'-out',cert,'-days','1','-subj','/CN='+host,
    '-addext','subjectAltName=DNS:'+host,'-addext','extendedKeyUsage=serverAuth'],
    {stdio:'ignore',timeout:30000});
  return {privateKey:fs.readFileSync(key,'utf8'),certificate:fs.readFileSync(cert,'utf8')};
}


async function run(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-local-service-'));
  let lab,now=1000;
  try{
    const keys=certificate(dir,'local','financial-lab.invalid');
    lab=createLocalFinancialLab({environment:'synthetic',clock:()=>now,...keys,ca:keys.certificate});
    assert.throws(()=>lab.issue('a'));
    await lab.start();
    const a=lab.issue('a'),b=lab.issue('b');
    const balance={action:'READ_BALANCE'},own={action:'READ_OWN_ORDER',orderId:lab.ids.aOrder};
    const other={action:'READ_OWN_ORDER',orderId:lab.ids.bOrder};
    const check=async(s,q,kind)=>{const v=await lab.read(s.token,q);assert.equal(v.ok,true);assert.equal(v.kind,kind);assert.equal(v.mode,'synthetic');};
    await check(a,balance,'wallet');await check(a,own,'remittance');await check(a,{action:'READ_COIN_BALANCE'},'digital_coin');
    await check(a,{action:'READ_OWN_CONVERSION',quoteId:lab.ids.aConversion},'conversion');
    await check(b,balance,'wallet');await check(b,other,'remittance');
    assert.deepEqual(await lab.read(a.token,other),{ok:false,code:'DENIED'});
    assert.deepEqual(await lab.read(b.token,own),{ok:false,code:'DENIED'});
    console.log('OK 01 standalone local service, four read types and account separation');
    assert.equal(lab.revoke(a.sessionId),true);
    assert.deepEqual(await lab.read(a.token,balance),{ok:false,code:'DENIED'});
    now=61000;assert.deepEqual(await lab.read(b.token,balance),{ok:false,code:'DENIED'});
    const fresh=lab.issue('a');await check(fresh,balance,'wallet');
    console.log('OK 02 revocation, expiry and fresh issuance');
    now=301000;assert.throws(()=>lab.issue('a'));
    assert.deepEqual(await lab.read(fresh.token,balance),{ok:false,code:'DENIED'});
    await lab.close();assert.throws(()=>lab.issue('a'));
    assert.deepEqual(await lab.read(fresh.token,balance),{ok:false,code:'UNAVAILABLE'});
    await assert.rejects(()=>lab.start());
    console.log('OK 03 laboratory expiry, shutdown and no restart');
    console.log('Completed 3 local service smoke checks; loopback only.');
  }finally{try{await lab?.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
