'use strict';
// Manual only. No execution on import, no CI registration.
// Node 22 + local OpenSSL required. Creates short-lived synthetic certificates
// in a temporary directory and binds exclusively to loopback. No external DNS,
// real credentials, Supabase, actual financial records, or Android APK.
// A stub runtime isolates TLS and wire behavior; this is not auth validation.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {createSyntheticFinancialLoopback}=require('./identity-financial-https-loopback.draft.cjs');
const denied={ok:false,code:'DENIED'},unavailable={ok:false,code:'UNAVAILABLE'};
const wallet={action:'READ_BALANCE'};
const orderId='10000000-0000-4000-8000-000000000011';
const quoteId='10000000-0000-4000-8000-000000000012';
function certificate(dir,name,host){
  const key=path.join(dir,name+'.key'),cert=path.join(dir,name+'.crt');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes',
    '-keyout',key,'-out',cert,'-days','1','-subj','/CN='+host,
    '-addext','subjectAltName=DNS:'+host,'-addext','extendedKeyUsage=serverAuth'],
    {stdio:'ignore',timeout:30000});
  return {privateKey:fs.readFileSync(key,'utf8'),certificate:fs.readFileSync(cert,'utf8')};
}
async function run(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-tls-fixture-'));
  const instances=[];
  let count=0,calls=0;
  const handle=Object.freeze({});
  const runtime={read(h,q){
    calls++;
    if(h!==handle)return denied;
    const ok=(kind,value)=>({ok:true,mode:'synthetic',kind,value:{mode:'sandbox',...value}});
    if(q.action==='READ_BALANCE')return ok('wallet',{asset:'DIGITAL_TEST',availableMinor:'1000',reservedMinor:'200',totalMinor:'1200'});
    if(q.action==='READ_COIN_BALANCE')return ok('digital_coin',{asset:'COIN_TEST',availableMinor:'5000',reservedMinor:'100',totalMinor:'5100'});
    if(q.action==='READ_OWN_ORDER'&&q.orderId===orderId)return ok('remittance',{orderId,status:'paid',
      source:{currency:'USD',principalMinor:'1000',feeMinor:'100',totalMinor:'1100'},
      destination:{currency:'HNL',amountMinor:'25000'},acceptedAt:'2000-01-01T00:00:00.000Z'});
    if(q.action==='READ_OWN_CONVERSION'&&q.quoteId===quoteId)return ok('conversion',{quoteId,
      direction:'digital_to_coin',digitalMinor:'100',coinMinor:'200',state:'confirmed'});
    return denied;
  }};
  function make(cert,ca){
    const h=createSyntheticFinancialLoopback({environment:'synthetic',runtime,
      resolveFixtureToken:t=>t==='fixture-valid'?handle:null,nextRequestId:randomUUID,...cert,ca});
    instances.push(h);return h;
  }
  const check=async(label,fn)=>{await fn();count++;process.stdout.write('OK '+label+'\n');};
  try{
    const good=certificate(dir,'good','financial-lab.invalid');
    const wrong=certificate(dir,'wrong','other-lab.invalid');
    const h=make(good,good.certificate);
    await check('01 no listener before explicit start',async()=>{
      assert.deepEqual(await h.read('fixture-valid',wallet),unavailable);
      assert.equal(calls,0);
    });
    await h.start();
    await check('02 verified TLS carries four independent read projections',async()=>{
      for(const [query,kind] of [[wallet,'wallet'],[{action:'READ_COIN_BALANCE'},'digital_coin'],
          [{action:'READ_OWN_ORDER',orderId},'remittance'],
          [{action:'READ_OWN_CONVERSION',quoteId},'conversion']]){
        const v=await h.read('fixture-valid',query);assert.equal(v.ok,true);assert.equal(v.kind,kind);
        assert.ok(Object.isFrozen(v));assert.ok(Object.isFrozen(v.value));
      }
      assert.equal(calls,4);
    });
    await check('03 unknown synthetic credentials denied',async()=>{
      const before=calls;assert.deepEqual(await h.read('fixture-unknown',wallet),denied);
      assert.equal(calls,before);
    });
    await check('04 invalid query and cancellation never reach runtime',async()=>{
      const before=calls;
      assert.deepEqual(await h.read('fixture-valid',{action:'TRANSFER'}),denied);
      assert.deepEqual(await h.read('fixture-valid',{action:'READ_BALANCE',root:orderId}),denied);
      const c=new AbortController();c.abort();
      assert.deepEqual(await h.read('fixture-valid',wallet,c.signal),unavailable);
      assert.equal(calls,before);
    });
    await check('05 untrusted certificate rejected',async()=>{
      const before=calls,bad=make(good,wrong.certificate);
      try{await bad.start();assert.deepEqual(await bad.read('fixture-valid',wallet),unavailable);
        assert.equal(calls,before);}finally{await bad.close();}
    });
    await check('06 trusted certificate with wrong hostname rejected',async()=>{
      const before=calls,bad=make(wrong,wrong.certificate);
      try{await bad.start();assert.deepEqual(await bad.read('fixture-valid',wallet),unavailable);
        assert.equal(calls,before);}finally{await bad.close();}
    });
    await check('07 closed listener cannot be reused',async()=>{
      await h.close();
      const before=calls;assert.deepEqual(await h.read('fixture-valid',wallet),unavailable);
      await assert.rejects(h.start());assert.equal(calls,before);
    });
    process.stdout.write('Completed '+count+' loopback TLS checks; stub runtime, no physical Android evidence.\n');
  }finally{
    try{await Promise.all(instances.map(h=>h.close()));}
    finally{fs.rmSync(dir,{recursive:true,force:true});}
  }
}
if(require.main===module)run().catch(()=>{process.stderr.write('Synthetic TLS checks failed.\n');process.exitCode=1;});
module.exports=Object.freeze({run});
