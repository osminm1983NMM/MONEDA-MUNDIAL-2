'use strict';
// Isolated React + genuine async mobile host, mocked native primitives and
// deferred transport. No network, actual accounts, native device or APK.
const assert=require('node:assert/strict');
const {createSyntheticFinancialAsyncScreen}=require('../../financial-sandbox/mobile/identity-financial-async-screen.draft.cjs');
const {createSyntheticFinancialAsyncHost}=require('../../financial-sandbox/mobile/identity-financial-async-host.draft.cjs');
async function run(){
 const React=require('react'),Renderer=require('react-test-renderer'),{act}=Renderer;
 assert.equal(React.version,'19.1.0');
 assert.equal(require('react-test-renderer/package.json').version,'19.1.0');
 const prev=global.IS_REACT_ACT_ENVIRONMENT,oldSet=global.setInterval,oldClear=global.clearInterval;
 let tree=null,now=1000,count=0,tid=0;
 const timers=new Map(),listeners=new Set(),calls=[],events=[];
 const AppState={currentState:'active',addEventListener(event,fn){
   assert.equal(event,'change');listeners.add(fn);return {remove(){listeners.delete(fn);}};
 }};
 const Native={View:'View',Text:'Text',TextInput:'TextInput',TouchableOpacity:'TouchableOpacity',AppState};
 const client={read(token,query,signal){return new Promise(resolve=>calls.push({token,query,signal,resolve}));}};
 const host=createSyntheticFinancialAsyncHost({environment:'synthetic',client,clock:()=>now,maxVisibleMs:5000});
 const Screen=createSyntheticFinancialAsyncScreen({React,Native,environment:'synthetic'});
 const A=Object.freeze({token:'fixture-A',expiresAtMs:30000}),B=Object.freeze({token:'fixture-B',expiresAtMs:30000});
 const C=Object.freeze({token:'fixture-C',expiresAtMs:10000});
 const onSessionEnd=reason=>events.push(reason);
 const element=session=>React.createElement(Screen,{host,session,onSessionEnd});
 const text=()=>JSON.stringify(tree.toJSON());
 const button=label=>tree.root.findAllByType('TouchableOpacity').find(n=>n.findAllByType('Text').some(t=>t.props.children===label));
 const field=label=>tree.root.findAllByType('TextInput').find(n=>n.props.accessibilityLabel===label);
 const press=async label=>{const b=button(label);assert.ok(b);assert.equal(b.props.disabled,false);await act(async()=>{b.props.onPress();});};
 const select=async(label,value)=>{await act(async()=>{field(label).props.onChangeText(value);});};
 const resolve=async(call,result)=>{await act(async()=>{call.resolve(result);});};
 const tick=async()=>{await act(async()=>{for(const fn of [...timers.values()])fn();});};
 const result=(amount,kind='wallet')=>({ok:true,mode:'synthetic',kind,value:{mode:'sandbox',asset:kind==='wallet'?'DIGITAL_TEST':'COIN_TEST',availableMinor:amount,reservedMinor:'0',totalMinor:amount}});
 const check=async(label,fn)=>{await fn();count++;process.stdout.write('OK '+label+'\n');};
 const id='10000000-0000-4000-8000-000000000001';
 global.IS_REACT_ACT_ENVIRONMENT=true;
 global.setInterval=(fn,ms)=>{assert.equal(ms,250);const n=++tid;timers.set(n,fn);return n;};
 global.clearInterval=n=>timers.delete(n);
 try{
  await check('01 asynchronous read displays only validated synthetic projection',async()=>{
   await act(async()=>{tree=Renderer.create(element(A));});
   await press('Consultar saldo digital');
   assert.ok(text().includes('Consultando'));
   assert.equal(button('Consultar saldo Coin').props.disabled,true);
   assert.deepEqual(calls.at(-1).query,{action:'READ_BALANCE'});
   await resolve(calls.at(-1),result('11111'));
   assert.ok(text().includes('11111'));assert.equal(host.current().state,'ready');
  });
  await check('02 changing selection cancels pending query and discards late response',async()=>{
   await press('Consultar saldo digital');const old=calls.at(-1);
   await select('Identificador de remesa',id);assert.equal(old.signal.aborted,true);
   await resolve(old,result('22222'));assert.ok(!text().includes('22222'));
   assert.equal(host.current().state,'idle');
  });
  await check('03 account replacement suppresses obsolete callbacks and results',async()=>{
   await press('Consultar saldo digital');const old=calls.at(-1),stale=button('Consultar saldo Coin').props.onPress;
   await act(async()=>{tree.update(element(B));});assert.equal(old.signal.aborted,true);
   const n=calls.length;await act(async()=>{stale();});assert.equal(calls.length,n);
   await resolve(old,result('33333'));assert.ok(!text().includes('33333'));
   assert.equal(field('Identificador de remesa').props.value,'');
   await press('Consultar saldo Coin');assert.equal(calls.at(-1).token,'fixture-B');
   await resolve(calls.at(-1),result('44444','digital_coin'));assert.ok(text().includes('44444'));
  });
  await check('04 display lease expires without network polling',async()=>{
   const n=calls.length;now=6000;await tick();
   assert.ok(!text().includes('44444'));assert.equal(host.current().state,'idle');assert.equal(calls.length,n);
  });
  await check('05 background cancels transport and prevents late display',async()=>{
   await press('Consultar saldo digital');const old=calls.at(-1);
   await act(async()=>{AppState.currentState='background';for(const fn of [...listeners])fn('background');});
   assert.equal(old.signal.aborted,true);await resolve(old,result('55555'));
   assert.ok(!text().includes('55555'));assert.ok(text().includes('Sesión de prueba cerrada.'));
   assert.equal(listeners.size,0);assert.equal(timers.size,0);assert.equal(events.at(-1),'background');
   AppState.currentState='active';
  });
  await check('06 expired session discards pending response',async()=>{
   await act(async()=>{tree.update(element(C));});
   await press('Consultar saldo digital');const old=calls.at(-1);
   now=10000;await tick();assert.equal(old.signal.aborted,true);
   await resolve(old,result('66666'));assert.ok(!text().includes('66666'));
   assert.equal(host.current().state,'closed');
  });
  await check('07 invalid result and unmount cannot retain private data',async()=>{
   const D=Object.freeze({token:'fixture-D',expiresAtMs:30000});
   await act(async()=>{tree.update(element(D));});await press('Consultar saldo digital');
   await resolve(calls.at(-1),result('77777','digital_coin'));
   assert.ok(!text().includes('77777'));assert.equal(host.current().state,'unavailable');
   await press('Consultar saldo digital');const old=calls.at(-1);
   await act(async()=>{tree.unmount();});tree=null;assert.equal(old.signal.aborted,true);
   await resolve(old,result('88888'));assert.equal(host.current().state,'closed');
   assert.equal(timers.size,0);assert.equal(listeners.size,0);
  });
  process.stdout.write('Completed '+count+' async screen checks; not physical Android evidence.\n');
 }finally{
  try{if(tree)await act(async()=>{tree.unmount();});host.dispose();}
  finally{global.IS_REACT_ACT_ENVIRONMENT=prev;global.setInterval=oldSet;global.clearInterval=oldClear;}
 }
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports=Object.freeze({run});
