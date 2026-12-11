'use strict';
// Manual synthetic screen contract tests. The minimal hook harness models
// committed layout effects and state updates, NOT the React Native runtime.
// No Android renderer, network, real credentials, database or installed APK.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createCustomerGatewayScreen}=require('./customer-gateway-screen.js');
const {projectCustomerNavigation}=require('../../scripts/proposals/customer-navigation-contract.manual.cjs');
const gateway='https://sandbox.invalid',issuer='https://tfamyuqqpenilnovqjpp.supabase.co/auth/v1';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const orderA='00000000-0000-4000-8000-000000000010';
const session=sub=>Object.freeze({accessToken:'e30.'+Buffer.from(JSON.stringify({iss:issuer,role:'authenticated',is_anonymous:false,sub})).toString('base64url')+'.synthetic',expiresAt:Math.floor(Date.now()/1000)+120});
const snapshot={kind:'immutable_wallet_snapshot',exportedAt:'2026-11-27T12:00:00.000Z'};
const portfolio=n=>({mode:'sandbox',assets:[{asset:'DIGITAL_TEST',availableMinor:n,reservedMinor:'0',totalMinor:n},{asset:'COIN_TEST',availableMinor:'0',reservedMinor:'0',totalMinor:'0'}],pendingRedemptionUsdMinor:'0',conversions:[]});
const order={mode:'sandbox',orderId:orderA,status:'funding_pending',source:{currency:'USD',principalMinor:'100',feeMinor:'2',totalMinor:'102'},destination:{currency:'HNL',amountMinor:'250000'},acceptedAt:snapshot.exportedAt};
const navigation=locale=>projectCustomerNavigation({environment:'sandbox',locale,sessionState:'verified',services:{wallet:'read_only',history:'unavailable',remittances:'read_only',digital_coin:'read_only'}});
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store',...headers}});
const denied=()=>json({ok:false,code:'AUTH_REQUIRED'},401,{'www-authenticate':'Bearer'});
const defer=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function harness(){
 let cursor=0,dirty=true,tree,props,Screen;
 const slots=[],effects=[];
 const React={
  createElement:(type,props,...children)=>({type,props:props??{},children}),
  useState(initial){const i=cursor++;if(!slots[i])slots[i]={value:typeof initial==='function'?initial():initial};return [slots[i].value,next=>{const value=typeof next==='function'?next(slots[i].value):next;if(!Object.is(slots[i].value,value)){slots[i].value=value;dirty=true;}}];},
  useRef(initial){const i=cursor++;if(!slots[i])slots[i]={current:initial};return slots[i];},
  useLayoutEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,k)=>!Object.is(v,old.deps[k]))||deps.length!==old.deps.length)effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}
 };
 function flush(){for(let i=0;dirty;i++){a.ok(i<30,'render loop');dirty=false;cursor=0;tree=Screen(props);for(const effect of effects.splice(0))effect();}return tree;}
 return {React,mount(component,next){Screen=component;props=next;dirty=true;return flush();},update(next){props=next;dirty=true;return flush();},flush,unmount(){for(const slot of slots)slot?.cleanup?.();}};
}
function expand(node){
 if(node==null||typeof node==='boolean'||typeof node==='string')return node;
 if(typeof node.type==='function')return expand(node.type(node.props));
 return {...node,children:node.children.map(expand)};
}
function nodes(node){return !node||typeof node!=='object'?[]:[node,...node.children.flatMap(nodes)];}
const words=node=>typeof node==='string'?node:node?.children?.map(words).join(' ')||'';
const button=(tree,text)=>{const b=nodes(tree).find(n=>n.type==='TouchableOpacity'&&words(n)===text);a.ok(b,text);return b.props.onPress;};
const input=tree=>nodes(tree).find(n=>n.type==='TextInput');
function setup(t,{configured=true,locale='es',intercept}={}){
 const h=harness(),listeners=new Set(),calls=[],ends=[],sa=session(A),sb=session(B);
 const AppState={currentState:'active',addEventListener(event,fn){a.equal(event,'change');listeners.add(fn);return {remove(){listeners.delete(fn);}};}};
 const Native={View:'View',Text:'Text',TextInput:'TextInput',TouchableOpacity:'TouchableOpacity',AppState};
 const screen=createCustomerGatewayScreen({React:h.React,Native,environment:'sandbox',approvedGatewayOrigin:configured?gateway:null,locale,expoFetch:async(url,init)=>{
  a.equal(url,gateway+'/v1/sandbox/customer/read');
  const actor=init.headers.authorization==='Bearer '+sa.accessToken?A:init.headers.authorization==='Bearer '+sb.accessToken?B:null;a.ok(actor);
  const action=JSON.parse(init.body);calls.push({actor,action,signal:init.signal});
  const special=intercept?.(actor,action,init.signal);if(special!==undefined)return special;
  if(action.service==='navigation')return json({ok:true,value:navigation(locale)});
  if(action.service==='remittances')return json({ok:true,value:order});
  return json({ok:true,value:portfolio(actor===A?'111111':'222222'),snapshot});
 }});
 const endA=reason=>ends.push([A,reason]),endB=reason=>ends.push([B,reason]);
 const settle=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate);return expand(h.flush());};
 t.after(()=>h.unmount());
 return {h,screen,sa,sb,endA,endB,calls,ends,listeners,settle,
  mount:(s=sa,cb=endA)=>h.mount(screen,{session:s,onSessionEnd:cb}),
  update:(s,cb)=>h.update({session:s,onSessionEnd:cb}),
  change(state){AppState.currentState=state;for(const fn of [...listeners])fn(state);},
  tree:()=>expand(h.flush())};
}
test('unconfigured screen stays disconnected without transport or lifecycle subscription',async t=>{
 const f=setup(t,{configured:false});f.mount();
 const tree=await f.settle();a.match(words(tree),/Servicio financiero no conectado/);
 a.equal(f.calls.length,0);a.equal(f.listeners.size,0);a.equal(input(tree),undefined);
});
test('verified screen reuses dated wallet and selection prompt, never offers monetary writes',async t=>{
 const f=setup(t);f.mount();let tree=await f.settle();
 a.match(words(tree),/Introduce un identificador válido/);a.match(words(tree),/Historial general no disponible/);
 button(tree,'Actualizar billetera')();tree=await f.settle();
 a.match(words(tree),/111111/);a.match(words(tree),/NO es saldo en tiempo real/);
 a.equal((words(tree).match(/Moneda Mundial Digital/g)||[]).length,1);
 input(tree).props.onChangeText(orderA);tree=f.tree();button(tree,'Consultar estado')();tree=await f.settle();
 a.match(words(tree),/2\.500,00 HNL/);a.doesNotMatch(words(tree),/Enviar dinero|Recargar saldo/);
});
test('parent account replacement and null session erase old wallet and reject stale presses',async t=>{
 const f=setup(t);f.mount();let tree=await f.settle();button(tree,'Actualizar billetera')();tree=await f.settle();
 a.match(words(tree),/111111/);const stale=button(tree,'Actualizar billetera');
 f.update(f.sb,f.endB);a.doesNotMatch(words(f.tree()),/111111/);
 tree=await f.settle();const n=f.calls.length;stale();a.equal(f.calls.length,n);
 button(tree,'Actualizar billetera')();tree=await f.settle();a.match(words(tree),/222222/);a.doesNotMatch(words(tree),/111111/);
 f.update(null,f.endB);a.doesNotMatch(words(f.tree()),/222222/);a.equal(f.listeners.size,0);
});
test('background closes locally, cancels pending request and never resumes automatically',async t=>{
 const pending=defer(),started=defer();
 const f=setup(t,{intercept:(actor,action,signal)=>{if(action.service==='wallet'){started.resolve(signal);return pending.promise;}}});
 f.mount();const tree=await f.settle();button(tree,'Actualizar billetera')();
 const signal=await started.promise;f.change('background');a.equal(signal.aborted,true);
 a.deepEqual(f.ends,[[A,'background']]);a.equal(f.listeners.size,0);
 pending.resolve(json({ok:true,value:portfolio('111111'),snapshot}));await f.settle();
 f.change('active');a.doesNotMatch(words(f.tree()),/111111|Actualizar billetera/);a.equal(f.ends.length,1);
});
test('expired session and current authorization denial close without exposing private state',async t=>{
 const f=setup(t,{intercept:(actor,action)=>action.service==='wallet'?denied():undefined});
 f.mount({...f.sa,expiresAt:1},f.endA);a.equal(f.calls.length,0);a.deepEqual(f.ends,[[A,'session_unavailable']]);
 f.update(f.sa,f.endA);let tree=await f.settle();button(tree,'Actualizar billetera')();tree=await f.settle();
 a.deepEqual(f.ends,[[A,'session_unavailable'],[A,'authorization_lost']]);a.doesNotMatch(words(tree),/111111|Actualizar billetera/);a.equal(f.listeners.size,0);
});
test('explicit logout is idempotent and retires the session-bound callback',async t=>{
 const f=setup(t);f.mount();let tree=await f.settle();const logout=button(tree,'Cerrar sesión');
 logout();logout();a.deepEqual(f.ends,[[A,'logout']]);a.equal(f.listeners.size,0);
 f.update(f.sb,f.endB);tree=await f.settle();logout();a.deepEqual(f.ends,[[A,'logout']]);
 button(tree,'Cerrar sesión')();a.deepEqual(f.ends,[[A,'logout'],[B,'logout']]);
});
