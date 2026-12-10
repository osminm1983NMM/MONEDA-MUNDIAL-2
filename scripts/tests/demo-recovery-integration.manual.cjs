'use strict';
// Manual-only differential tests of the PROPOSED App.js handlers, not the installed app.
// No SDK, network, device, credentials or build. Run only on explicit authorization.
const {test}=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {createRecoveryQuarantine}=require('../proposals/demo-recovery-quarantine.cjs');
const root=path.resolve(__dirname,'../..');
const source=()=>execFileSync(process.execPath,[path.join(root,'scripts/proposals/render-demo-recovery-quarantine.cjs')],{encoding:'utf8'});
function harness(app,store){
 function section(start,end){const i=app.indexOf(start),j=app.indexOf(end,i+start.length);a.ok(i>=0&&j>i);return app.slice(i,j);}
 const code=section('function invalidateFinancialSession()', 'const reservationReaderRef')+'\n'+
 section('    const handleAuthUrl = async url => {','\n\n    supabase.auth.getSession()')+'\n'+
 section('    const { data: { subscription } } = supabase.auth.onAuthStateChange(','\n    const linkingSubscription')+'\n'+
 section('  async function saveNewPassword() {','\n  async function recoverPendingOperation')+'\n'+
 section('  async function discardInterruptedRecovery() {','\n  async function logout()')+
 '\nreturn {handleAuthUrl,saveNewPassword,discardInterruptedRecovery};';
 const q=createRecoveryQuarantine(store,'sb-synthetic-auth-token');
 const startupQuarantine=q.restore();
 const ref=current=>({current}),noop=()=>{};
 const refs={reservationSessionRevisionRef:ref(0),refreshAccountVersionRef:ref(0),confirmationRef:ref(null),verifiedWalletRef:ref(null),busyRef:ref(false),pickupBusyRef:ref(false),pickupOrdersBusyRef:ref(false),pickupCancelBusyRef:ref(false),swapBusyTokenRef:ref(null),swapQuoteRef:ref(null),accountPrivacyRef:ref({blocked:true}),recoveryActorRef:ref(null),authEventUserRef:ref(null),recoveryCodeStateRef:ref({inFlight:new Set(),processed:new Set()})};
 let current=null,screen='Inicio',busy=false,callback,blocked=true,fields=['',''],exchanges=0,updates=0,outs=0;
 const control={}; const messages=[];
 const emit=(event,id)=>callback(event,id?{user:{id}}:null);
 const supabase={auth:{
  onAuthStateChange(cb){callback=cb;return {data:{subscription:{}}};},
  async exchangeCodeForSession(){exchanges++;a.equal(q.isBlocked(),true);a.equal(await store.getItem('sb-synthetic-auth-token-recovery-quarantine-v1'),'recovery-pending-v1');if(control.exchangeError)return {error:Error('synthetic')};emit('PASSWORD_RECOVERY','A');return {data:{session:{user:{id:'A'}},redirectType:'recovery'},error:null};},
  async updateUser(){updates++;return {error:control.updateError?Error('synthetic'):null};},
  async signOut(){outs++;if(control.signOutError)return {error:Error('synthetic')};emit('SIGNED_OUT',null);return {error:null};},
  async getSession(){return {data:{session:current?{user:{id:current}}:null},error:null};}
 }};
 const scope={...refs,supabase,URL,recoveryQuarantine:q,startupQuarantine,beginAuthBusy:()=>{if(busy)return false;busy=true;return true;},endAuthBusy:()=>{busy=false;},setNewPassword:v=>{fields[0]=v;},setConfirmNewPassword:v=>{fields[1]=v;},setPassword:noop,setScreen:v=>{screen=v;},setSession:s=>{current=s?.user?.id||null;},setAuthLoading:noop,setSessionRevision:noop,setWallet:noop,setSyncing:noop,setAccountPrivacyBlocked:noop,setQuarantineBlocked:v=>{blocked=v;},message:(...args)=>messages.push(args),getCurrent:()=>current,getFields:()=>fields};
 const patched=code.replace('async function saveNewPassword() {','async function saveNewPassword() { userId=getCurrent(); [newPassword,confirmNewPassword]=getFields();');
 const handlers=Function(...Object.keys(scope),'let active=true,authEventReceived=false,userId,newPassword,confirmNewPassword; const isCurrentUser=id=>!!id&&id===getCurrent()&&id===authEventUserRef.current;'+patched)(...Object.values(scope));
 return {...handlers,control,emit,q,ready:startupQuarantine,setFields:(x,y)=>{fields=[x,y];},state:()=>({current,screen,busy,blocked,exchanges,updates,outs,messages})};
}
const link='com.monedamundial.app://auth/reset-password?code=synthetic';
function storage(){const entries=new Map();return {async getItem(k){return entries.get(k)??null;},async setItem(k,v){entries.set(k,v);},async removeItem(k){entries.delete(k);}};}
test('verified recovery changes password, signs out and requires fresh login',async()=>{
 const h=harness(source(),storage());await h.ready;await h.handleAuthUrl(link);
 a.equal(h.state().screen,'CambiarContraseña');h.setFields('synthetic-pass','synthetic-pass');
 await h.saveNewPassword();a.equal(h.state().updates,1);a.equal(h.state().outs,1);a.equal(h.state().current,null);a.equal(h.q.isBlocked(),false);
});
test('failed signout after password update leaves recovery blocked',async()=>{
 const h=harness(source(),storage());await h.ready;await h.handleAuthUrl(link);h.setFields('synthetic-pass','synthetic-pass');h.control.signOutError=true;
 await h.saveNewPassword();a.equal(h.state().updates,1);a.equal(h.q.isBlocked(),true);a.equal(h.state().screen,'Inicio');
 h.control.signOutError=false;await h.discardInterruptedRecovery();a.equal(h.q.isBlocked(),false);a.equal(h.state().current,null);
});
test('failed durable marker prevents SDK exchange',async()=>{
 const store=storage();store.setItem=async()=>{throw Error('synthetic storage failure');};
 const h=harness(source(),store);await h.ready;await h.handleAuthUrl(link);a.equal(h.state().exchanges,0);a.equal(h.q.isBlocked(),true);
});
test('recreated process retains quarantine until verified signout',async()=>{
 const store=storage(),app=source();const first=harness(app,store);await first.ready;await first.handleAuthUrl(link);
 const second=harness(app,store);await second.ready;second.emit('INITIAL_SESSION','A');a.equal(second.q.isBlocked(),true);a.equal(second.state().screen,'Inicio');
 await second.discardInterruptedRecovery();a.equal(second.state().current,null);a.equal(second.q.isBlocked(),false);
});
test('failed exchange remains blocked without password form',async()=>{
 const h=harness(source(),storage());await h.ready;h.control.exchangeError=true;await h.handleAuthUrl(link);
 a.equal(h.state().exchanges,1);a.equal(h.q.isBlocked(),true);a.notEqual(h.state().screen,'CambiarContraseña');
});
