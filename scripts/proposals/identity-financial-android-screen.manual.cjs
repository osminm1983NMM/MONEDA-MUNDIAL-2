'use strict';
// MANUAL ONLY: prepared, not executed. No network, Supabase, device, APK,
// real accounts, production configuration or CI registration.
// Requires React 19.1.0 and react-test-renderer 19.1.0 in a disposable
// harness. Do not alter the application's package manifest or lockfile.
// Real React hooks; mocked Native components, AppState, timer and host.
// This validates screen lifecycle behavior, NOT native Android rendering,
// real authentication or end-to-end authorization.
const assert=require('node:assert/strict');
const {createSyntheticFinancialAndroidScreen}=require('./identity-financial-android-screen.draft.cjs');
async function run(){
  const React=require('react'),Renderer=require('react-test-renderer');
  assert.equal(React.version,'19.1.0');
  assert.equal(require('react-test-renderer/package.json').version,'19.1.0');
  const {act}=Renderer;
  const previousAct=global.IS_REACT_ACT_ENVIRONMENT;
  const originalSet=global.setInterval,originalClear=global.clearInterval;
  const timers=new Map(),listeners=new Set();
  let timerId=0,tree=null,count=0;
  const AppState={currentState:'active',addEventListener(event,fn){
    assert.equal(event,'change');listeners.add(fn);
    return {remove(){listeners.delete(fn);}};
  }};
  const Native={View:'View',Text:'Text',TextInput:'TextInput',
    TouchableOpacity:'TouchableOpacity',AppState};
  const Screen=createSyntheticFinancialAndroidScreen({React,Native,environment:'synthetic',locale:'es'});
  const warning='PRUEBA — SIN DINERO REAL';
  const state=(name,extra={})=>Object.freeze({mode:'synthetic',warning,
    moneyActionsEnabled:false,state:name,...extra});
  const A=Object.freeze({}),B=Object.freeze({}),retired=new Set(),calls=[],events=[];
  let active=null,view=state('closed');
  const host={
    replaceSession(h){if(active)retired.add(active);active=null;view=state('closed');
      if((h===A||h===B)&&!retired.has(h)){active=h;view=state('idle');}return view;},
    current(){return view;},
    read(q){assert.ok(active);calls.push({...q});view=state('ready',{
      title:active===A?'FIXTURE A':'FIXTURE B',lines:[{label:'Dato',value:q.action}]});return view;},
    clear(){view=state('idle');return view;},
    closeLocal(){if(active)retired.add(active);active=null;view=state('closed');return view;}
  };
  const onSessionEnd=reason=>events.push(reason);
  const props=handle=>({host,handle,onSessionEnd});
  const element=handle=>React.createElement(Screen,props(handle));
  const renderText=()=>JSON.stringify(tree.toJSON());
  const button=label=>tree.root.findAllByType('TouchableOpacity').find(n=>
    n.findAllByType('Text').some(t=>t.props.children===label));
  const field=label=>tree.root.findAllByType('TextInput').find(n=>n.props.accessibilityLabel===label);
  const press=async label=>{const b=button(label);assert.ok(b);assert.equal(b.props.disabled,false);
    await act(async()=>b.props.onPress());};
  const select=async(label,value)=>{const f=field(label);assert.ok(f);await act(async()=>f.props.onChangeText(value));};
  const check=async(name,fn)=>{await fn();count++;process.stdout.write('OK '+name+'\n');};
  const id='10000000-0000-4000-8000-000000000001';
  global.IS_REACT_ACT_ENVIRONMENT=true;
  global.setInterval=(fn,ms)=>{assert.equal(ms,500);const i=++timerId;timers.set(i,fn);return i;};
  global.clearInterval=i=>{timers.delete(i);};
  try{
    await check('01 closed screen without verified handle',async()=>{
      await act(async()=>{tree=Renderer.create(element(null));});
      assert.ok(renderText().includes('Sesión de prueba cerrada.'));
      assert.equal(tree.root.findAllByType('TouchableOpacity').length,0);
    });
    await check('02 read-only controls and test warning',async()=>{
      await act(async()=>tree.update(element(A)));
      assert.ok(renderText().includes(warning));
      assert.equal(tree.root.findAllByType('TouchableOpacity').length,5);
      assert.equal(button('Consultar remesa').props.disabled,true);
      assert.equal(button('Consultar recibo').props.disabled,true);
      await press('Consultar saldo digital');
      assert.equal(calls.at(-1).action,'READ_BALANCE');
      assert.ok(renderText().includes('FIXTURE A'));
      await press('Consultar saldo Coin');
      assert.equal(calls.at(-1).action,'READ_COIN_BALANCE');
    });
    await check('03 selection clears old data and rejects invalid identifiers',async()=>{
      await select('Identificador de remesa','bad');
      assert.ok(!renderText().includes('FIXTURE A'));
      assert.equal(button('Consultar remesa').props.disabled,true);
      await select('Identificador de remesa',id);
      await press('Consultar remesa');
      assert.deepEqual(calls.at(-1),{action:'READ_OWN_ORDER',orderId:id});
      await select('Identificador de conversión',id);
      assert.ok(!renderText().includes('FIXTURE A'));
      await press('Consultar recibo');
      assert.deepEqual(calls.at(-1),{action:'READ_OWN_CONVERSION',quoteId:id});
    });
    let stalePress;
    await check('04 user replacement retires old events and selection',async()=>{
      stalePress=button('Consultar saldo digital').props.onPress;
      await act(async()=>tree.update(element(B)));
      assert.ok(!renderText().includes('FIXTURE A'));
      assert.equal(field('Identificador de remesa').props.value,'');
      assert.equal(field('Identificador de conversión').props.value,'');
      const before=calls.length;
      await act(async()=>stalePress());
      assert.equal(calls.length,before);
      await press('Consultar saldo digital');
      assert.ok(renderText().includes('FIXTURE B'));
    });
    await check('05 background clears private view and closes session',async()=>{
      const obsolete=button('Consultar saldo Coin').props.onPress;
      const before=calls.length;
      await act(async()=>{AppState.currentState='background';for(const cb of [...listeners])cb('background');});
      assert.ok(!renderText().includes('FIXTURE B'));
      assert.ok(renderText().includes('Sesión de prueba cerrada.'));
      assert.deepEqual(events,['background']);
      assert.equal(timers.size,0);assert.equal(listeners.size,0);
      await act(async()=>{AppState.currentState='active';obsolete();});
      assert.equal(calls.length,before);
      assert.equal(tree.root.findAllByType('TouchableOpacity').length,0);
    });
    await check('06 retired session cannot reopen and unmount releases listeners',async()=>{
      await act(async()=>tree.update(element(A)));
      assert.ok(renderText().includes('Sesión de prueba cerrada.'));
      assert.equal(events.at(-1),'authorization_lost');
      await act(async()=>tree.unmount());tree=null;
      assert.equal(listeners.size,0);assert.equal(timers.size,0);
    });
    process.stdout.write('Completed '+count+' mocked-native screen checks; not Android device evidence.\n');
  }finally{
    try{if(tree)await act(async()=>tree.unmount());}
    finally{global.setInterval=originalSet;global.clearInterval=originalClear;
      global.IS_REACT_ACT_ENVIRONMENT=previousAct;}
  }
}
if(require.main===module)run().catch(()=>{process.stderr.write('Synthetic screen checks failed.\n');process.exitCode=1;});
module.exports=Object.freeze({run});
