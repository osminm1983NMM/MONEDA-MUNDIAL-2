'use strict';
// Synthetic SDK adapter and disposable staging checks only. No actual SDK,
// network, Gradle, installation, production credentials or hosted database.
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createLabAuthFactory}=require('../../financial-sandbox/mobile/customer-lab-auth-adapter.cjs');
const {stage,scheme}=require('../stage-financial-gateway-candidate.cjs');
const root=path.resolve(__dirname,'../..'),revision='0123456789abcdef0123456789abcdef01234567';
const key='sb_publishable_synthetic_only_1234567890';
function fixture(){
 const clients=[],events=[],fetchImpl=()=>{throw Error('NO_NETWORK');};
 const createClient=(origin,publishableKey,config)=>{
  const index=clients.length;clients.push({origin,publishableKey,config});
  return {auth:{signInWithPassword:async c=>{events.push([index,'login',c]);return {data:{},error:null};},signOut:async o=>{events.push([index,'logout',o]);return {error:null};},dispose(){events.push([index,'dispose']);}}};
 };
 return {clients,events,fetchImpl,createClient,make:createLabAuthFactory({createClient,publishableKey:key,fetchImpl})};
}
test('reject non-publishable keys and missing explicit transport',()=>{
 const f=fixture();for(const publishableKey of [null,'sb_secret_synthetic','legacy.jwt.token','sb_publishable_short']){
  a.throws(()=>createLabAuthFactory({createClient:f.createClient,publishableKey,fetchImpl:f.fetchImpl}),/INVALID_LAB_AUTH_CONFIGURATION/);
 }
 a.throws(()=>createLabAuthFactory({createClient:f.createClient,publishableKey:key}),/INVALID_LAB_AUTH_CONFIGURATION/);a.equal(f.clients.length,0);
});
test('factory creates distinct LAB-only adapters with memory-only sessions',()=>{
 const f=fixture();a.equal(f.clients.length,0);const one=f.make(),two=f.make();a.notEqual(one,two);
 a.deepEqual(Object.keys(one).sort(),['signInWithPassword','signOut']);
 for(const c of f.clients){
  a.equal(c.origin,'https://tfamyuqqpenilnovqjpp.supabase.co');
  a.equal(c.publishableKey,key);a.deepEqual(c.config.auth,{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false});
  a.equal(c.config.global.fetch,f.fetchImpl);
 }
});
test('single login per adapter, local-only logout and idempotent retirement',async()=>{
 const f=fixture(),one=f.make(),two=f.make(),c={email:'a@example.invalid',password:'synthetic'};
 await one.signInWithPassword(c);await a.rejects(one.signInWithPassword(c),/AUTH_ADAPTER_ALREADY_USED/);
 a.throws(()=>one.signOut({scope:'global'}),/LOCAL_SCOPE_REQUIRED/);
 const first=one.signOut({scope:'local'});a.equal(one.signOut({scope:'local'}),first);a.deepEqual(await first,{error:null});
 await two.signInWithPassword(c);a.deepEqual(f.events.map(x=>x.slice(0,2)),[[0,'login'],[0,'logout'],[0,'dispose'],[1,'login']]);
});
test('retired adapter cannot accept first login; missing SDK methods fail closed',async()=>{
 const f=fixture(),one=f.make();await one.signOut({scope:'local'});
 await a.rejects(one.signInWithPassword({email:'x@example.invalid',password:'synthetic'}),/AUTH_ADAPTER_ALREADY_USED/);
 const broken=createLabAuthFactory({createClient:()=>({auth:{}}),publishableKey:key,fetchImpl:f.fetchImpl});
 a.throws(()=>broken(),/INVALID_LAB_AUTH_CLIENT/);
});
function copyFixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-candidate-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 // Copy only the reviewed manifest files from the read-only fixture.
 const source=fs.readFileSync(path.join(root,'scripts/stage-financial-gateway-candidate.cjs'),'utf8');
 const paths=[...source.matchAll(/^ '([^']+)':'[a-f0-9]{40}',?$/gm)].map(m=>m[1]);
 a.equal(paths.length,16);
 for(const p of paths){const dest=path.join(tmp,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,p),dest);}
 fs.writeFileSync(path.join(tmp,'App.js'),'original placeholder, not a runnable app');
 return tmp;
}
test('disposable candidate stage creates a separate package with no active gateway',t=>{
 const tmp=copyFixture(t);stage(tmp,revision);
 const config=JSON.parse(fs.readFileSync(path.join(tmp,'app.json'),'utf8')).expo;
 a.equal(config.android.package,'com.monedamundial.financialcandidate');a.equal(config.scheme,scheme);a.equal(config.android.allowBackup,false);
 a.equal(config.extra.buildRevision,revision);a.equal(config.extra.candidateMode,'disabled');a.equal(config.owner,undefined);a.equal(config.extra.eas,undefined);
 const entry=fs.readFileSync(path.join(tmp,'App.js'),'utf8');
 a.match(entry,/const approvedGatewayOrigin=null;/);a.match(entry,/const publishableKey=null;/);a.match(entry,/SIN DINERO REAL/);
 a.doesNotMatch(entry,/DemoApp|HostedFinancialLab|process\.env/);
});
test('manifest drift or enabled candidate fails before overwriting app',t=>{
 for(const p of ['package.json','financial-sandbox/mobile/customer-gateway-candidate-entry.jsx']){
  const tmp=copyFixture(t);fs.appendFileSync(path.join(tmp,p),'\n// unreviewed change');
  a.throws(()=>stage(tmp,revision),/SOURCE_DRIFT/);a.equal(fs.readFileSync(path.join(tmp,'App.js'),'utf8'),'original placeholder, not a runnable app');
 }
});
test('existing native tree or invalid revision prevents staging',t=>{
 const tmp=copyFixture(t);a.throws(()=>stage(tmp,'bad'),/INVALID_BUILD_REVISION/);
 fs.mkdirSync(path.join(tmp,'android'));a.throws(()=>stage(tmp,revision),/DISPOSABLE_UNSTAGED_CHECKOUT_REQUIRED/);
 a.equal(fs.readFileSync(path.join(tmp,'App.js'),'utf8'),'original placeholder, not a runnable app');
});
