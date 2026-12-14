'use strict';
// Parent-only synthetic contract: child is inspected as an element, not mounted.
// No SDK, network, device, real account, storage or financial activity.
const {test}=require('node:test'),a=require('node:assert/strict');
const {createCustomerGatewayAuthScreen}=require('./customer-gateway-auth-screen.js');
const issuer='https://tfamyuqqpenilnovqjpp.supabase.co/auth/v1',A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
function success(id=A,claims={}){
 const exp=Math.floor(Date.now()/1000)+120;
 return {error:null,data:{user:{id,is_anonymous:false},session:{expires_at:exp,access_token:'e30.'+Buffer.from(JSON.stringify({iss:issuer,sub:id,role:'authenticated',is_anonymous:false,exp,...claims})).toString('base64url')+'.synthetic'}}};
}
const defer=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(t,{origin='https://sandbox.invalid',results=[success()],reuse=false,signOutResult={error:null}}={}){
 let cursor=0,dirty=true,tree,closed=false;const slots=[],effects=[],listeners=new Set(),calls=[],retired=[],adapters=[];
 const React={
  createElement:(type,props,...children)=>({type,props:props??{},children}),
  useState(initial){const i=cursor++;if(!slots[i])slots[i]={value:initial};return [slots[i].value,v=>{if(!Object.is(slots[i].value,v)){slots[i].value=v;dirty=true;}}];},
  useRef(initial){const i=cursor++;if(!slots[i])slots[i]={current:initial};return slots[i];},
  useLayoutEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||!deps||deps.length!==old.deps?.length||deps.some((v,k)=>!Object.is(v,old.deps[k])))effects.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}
 };
 const AppState={currentState:'active',addEventListener(event,fn){a.equal(event,'change');listeners.add(fn);return {remove(){listeners.delete(fn);}};}};
 const Native={View:'View',Text:'Text',TextInput:'TextInput',TouchableOpacity:'TouchableOpacity',AppState};
 const Screen=createCustomerGatewayAuthScreen({React,Native,environment:'sandbox',approvedGatewayOrigin:origin,expoFetch:()=>{throw Error('UNEXPECTED_NETWORK');},createLabAuth:()=>{
  if(reuse&&adapters.length)return adapters[0];
  const index=adapters.length,adapter={signInWithPassword:async credentials=>{calls.push({index,credentials});return results[index];},signOut:async options=>{retired.push({index,options});return signOutResult;}};
  adapters.push(adapter);return adapter;
 }});
 function flush(){for(let i=0;dirty;i++){a.ok(i<30,'render loop');dirty=false;cursor=0;tree=Screen();for(const f of effects.splice(0))f();}return tree;}
 function unmount(){if(closed)return;closed=true;for(const s of slots)s?.cleanup?.();}
 t.after(unmount);
 const nodes=n=>n&&typeof n==='object'?[n,...n.children.flatMap(nodes)]:[];
 const words=n=>typeof n==='string'?n:n?.children?.map(words).join(' ')||'';
 const input=label=>nodes(flush()).find(n=>n.type==='TextInput'&&n.props.accessibilityLabel===label);
 function button(label){const b=nodes(flush()).find(n=>n.type==='TouchableOpacity'&&words(n)===label);a.ok(b,label);return b.props;}
 function enter(email='a@example.invalid',password='synthetic-only'){input('Correo de laboratorio').props.onChangeText(email);input('Contraseña de laboratorio').props.onChangeText(password);return button('Iniciar sesión');}
 async function settle(){for(let i=0;i<3;i++)await new Promise(setImmediate);return flush();}
 return {calls,retired,adapters,listeners,flush,unmount,button,input,enter,settle,words:()=>words(flush()),binding:()=>{const n=flush();return typeof n.type==='function'?n.props:null;},change(state){AppState.currentState=state;for(const f of [...listeners])f(state);}};
}
test('absent, insecure or direct database gateway does not accept credentials',t=>{
 for(const origin of [null,'http://sandbox.invalid','https://sandbox.invalid/path','https://tfamyuqqpenilnovqjpp.supabase.co','https://another.supabase.co','https://another.supabase.com','https://supabase.co','https://sandbox.invalid:8443','https://sandbox.invalid/','https://127.0.0.1','not-a-url']){
  const f=fixture(t,{origin});a.match(f.words(),/Servicio financiero no conectado/);a.equal(f.input('Correo de laboratorio'),undefined);a.equal(f.calls.length,0);a.equal(f.listeners.size,0);
 }
});
test('valid LAB response yields immutable session and session-bound callback; duplicate submit ignored',async t=>{
 const f=fixture(t),press=f.enter();a.equal(press.disabled,false);press.onPress();press.onPress();await f.settle();
 a.equal(f.calls.length,1);const b=f.binding();a.ok(b);a.ok(Object.isFrozen(b.session));a.equal(typeof b.onSessionEnd,'function');a.equal(f.binding().session,b.session);a.equal(f.binding().onSessionEnd,b.onSessionEnd);
 b.onSessionEnd('logout');await f.settle();a.equal(f.binding(),null);a.deepEqual(f.retired,[{index:0,options:{scope:'local'}}]);
});
test('invalid issuer, identity, anonymous or expiry claims cannot mount finance',async t=>{
 for(const claims of [{iss:'https://demo.invalid/auth/v1'},{sub:B},{is_anonymous:true},{role:'anon'},{exp:1}]){
  const f=fixture(t,{results:[success(A,claims)]});await f.enter().onPress();await f.settle();a.equal(f.binding(),null);a.match(f.words(),/No se pudo iniciar sesión/);a.equal(f.retired.length,1);
 }
});
test('cancelled pending login cannot publish late session; slot held until transport settles',async t=>{
 const pending=defer(),f=fixture(t,{results:[pending.promise]});const old=f.enter();const task=old.onPress();f.button('Cancelar').onPress();old.onPress();a.equal(f.calls.length,1);a.equal(f.binding(),null);
 pending.resolve(success());await task;await f.settle();a.equal(f.binding(),null);a.equal(f.retired.length,1);a.equal(f.input('Contraseña de laboratorio').props.value,'');
});
test('background clears credentials, fences previous form and retires active session',async t=>{
 const f=fixture(t),old=f.enter(),oldInput=f.input('Contraseña de laboratorio').props;
 f.change('background');f.change('active');old.onPress();oldInput.onChangeText('obsolete');a.equal(f.calls.length,0);a.equal(f.input('Contraseña de laboratorio').props.value,'');
 await f.enter().onPress();await f.settle();a.ok(f.binding());f.change('background');await f.settle();a.equal(f.binding(),null);a.equal(f.retired.length,1);
});
test('old child callback cannot terminate replacement account, and unmount retires current adapter',async t=>{
 const f=fixture(t,{results:[success(A),success(B)]});await f.enter().onPress();await f.settle();const old=f.binding();old.onSessionEnd('logout');await f.settle();
 await f.enter('b@example.invalid').onPress();await f.settle();const next=f.binding();a.ok(next);old.onSessionEnd('logout');a.equal(f.binding(),next);a.equal(f.retired.length,1);
 f.unmount();await f.settle();a.deepEqual(f.retired.map(x=>x.index),[0,1]);a.equal(f.listeners.size,0);
});
test('reused adapter rejected and ambiguous remote signout reported unconfirmed',async t=>{
 // null is deliberately not the SDK's explicit {error:null} success result.
 const g=fixture(t,{reuse:true,signOutResult:null});await g.enter().onPress();await g.settle();g.binding().onSessionEnd('logout');await g.settle();
 a.match(g.words(),/Revocación remota no confirmada/);await g.enter().onPress();await g.settle();a.equal(g.calls.length,1);a.equal(g.binding(),null);a.equal(g.retired.length,1);
});
