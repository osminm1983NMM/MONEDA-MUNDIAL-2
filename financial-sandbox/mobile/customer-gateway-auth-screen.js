'use strict';
// Candidate authentication parent for the validated financial screen.
// Not mounted by default; no live gateway, credentials, account linking or writes.
// createLabAuth is a trusted build-owned factory returning an isolated,
// non-persistent LAB auth adapter per login. Never inject a DEMO auth adapter.
// Adapter contract: signInWithPassword({email,password}) -> {data,error};
// signOut({scope:'local'}) -> {error}. Server still verifies every read.
const {createCustomerGatewayScreen}=require('./customer-gateway-screen.js');
const issuer='https://tfamyuqqpenilnovqjpp.supabase.co/auth/v1';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function sessionFrom(result){
 try{
  const s=result?.data?.session,u=result?.data?.user,t=s?.access_token;
  if(result?.error||typeof t!=='string'||t.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t)||u?.is_anonymous!==false||!uuid.test(u?.id??'')||!Number.isSafeInteger(s.expires_at)||s.expires_at*1000<=Date.now())return null;
  // Local routing and expiry checks only, never proof of signature or access.
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const part=t.split('.')[1];if(part.length%4===1)return null;
  let bits=0,n=0,encoded='';
  for(const ch of part){bits=(bits<<6)|alphabet.indexOf(ch);n+=6;if(n>=8){n-=8;encoded+='%'+((bits>>n)&255).toString(16).padStart(2,'0');}}
  const claims=JSON.parse(decodeURIComponent(encoded));
  if(claims.iss!==issuer||claims.role!=='authenticated'||claims.is_anonymous!==false||claims.sub!==u.id||claims.exp!==s.expires_at)return null;
  return Object.freeze({accessToken:t,expiresAt:s.expires_at});
 }catch{return null;}
}
const messages={
 es:{title:'Moneda Mundial | LAB Financiero',warning:'SOLO PRUEBAS · SIN DINERO REAL',unavailable:'Servicio financiero no conectado.',email:'Correo de laboratorio',password:'Contraseña de laboratorio',login:'Iniciar sesión',busy:'Verificando…',cancel:'Cancelar',failed:'No se pudo iniciar sesión. Utiliza una cuenta autorizada.',timeout:'La solicitud no respondió a tiempo. Se canceló el acceso local.',closed:'Sesión local cerrada.',unconfirmed:'Sesión local cerrada. Revocación remota no confirmada.'},
 en:{title:'Moneda Mundial | Financial LAB',warning:'TEST ONLY · NO REAL MONEY',unavailable:'Financial service not connected.',email:'Laboratory email',password:'Laboratory password',login:'Sign in',busy:'Verifying…',cancel:'Cancel',failed:'Unable to sign in. Use an authorized account.',timeout:'The request timed out. Local access was cancelled.',closed:'Local session closed.',unconfirmed:'Local session closed. Remote revocation not confirmed.'}
};
function createCustomerGatewayAuthScreen({React,Native,environment,approvedGatewayOrigin=null,expoFetch,locale='es',createLabAuth}={}){
 if(environment!=='sandbox'||!['es','en'].includes(locale)||typeof React?.useLayoutEffect!=='function'||!Native?.AppState)throw Error('INVALID_AUTH_SCREEN');
 // Reject malformed or direct Supabase gateway configuration before accepting
 // any credentials. This is a configuration check, not endpoint approval.
 let validOrigin=false;
 try{
  if(typeof approvedGatewayOrigin==='string'){
   const url=new URL(approvedGatewayOrigin);
   validOrigin=url.protocol==='https:'&&!url.username&&!url.password&&url.href===url.origin+'/'&&url.origin!==new URL(issuer).origin;
  }
 }catch{}
 const configured=validOrigin&&typeof createLabAuth==='function'&&typeof expoFetch==='function';
 const Financial=createCustomerGatewayScreen({React,Native,environment,approvedGatewayOrigin:configured?approvedGatewayOrigin:null,expoFetch,locale});
 const {useLayoutEffect,useState,useRef}=React,h=React.createElement,{View,Text,TextInput,TouchableOpacity}=Native,t=messages[locale];
 const style={body:{padding:16,gap:12},title:{fontSize:22,fontWeight:'700',color:'#fff'},warning:{color:'#f4cc81',fontWeight:'700'},text:{color:'#d4e0f1',fontSize:15},input:{color:'#fff',borderColor:'#36506f',borderWidth:1,padding:12,borderRadius:8},button:{padding:14,backgroundColor:'#276af1',borderRadius:8},buttonText:{color:'#fff',textAlign:'center',fontWeight:'700'}};
 return function CustomerGatewayAuthScreen(){
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[binding,setBinding]=useState(null),[busy,setBusy]=useState(false),[info,setInfo]=useState('');
  const life=useRef(null),committed=useRef(null);
  const usedAdapters=useRef(new WeakSet());
  useLayoutEffect(()=>{
   const ctx={live:true,generation:0,attempt:null,active:null};
   life.current=ctx;
   function current(rev){return ctx.live&&life.current===ctx&&ctx.generation===rev;}
   function retire(adapter,rev){
    if(!adapter)return;
    // Each adapter belongs to exactly one attempt. Retire it independently;
    // a late result can never log out a newer account's adapter.
    let timer;
    const operation=Promise.resolve().then(()=>adapter.signOut({scope:'local'})).then(r=>r!==null&&typeof r==='object'&&Object.hasOwn(r,'error')&&r.error===null,()=>false);
    const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),15000);});
    void Promise.race([operation,deadline]).then(ok=>{if(!ok&&current(rev))setInfo(t.unconfirmed);}).finally(()=>clearTimeout(timer));
   }
   function close(reason){
    if(!ctx.live||life.current!==ctx)return;
    committed.current=null;
    const rev=++ctx.generation,old=ctx.active;ctx.active=null;
    if(ctx.attempt){ctx.attempt.cancelled=true;clearTimeout(ctx.attempt.timer);}
    setBinding(null);setPassword('');setEmail('');setInfo(reason==='timeout'?t.timeout:t.closed);
    // Retain the single in-flight login slot until the actual SDK call settles.
    // Cancel is immediate for presentation, not a claim of transport cancellation.
    setBusy(ctx.attempt!==null);
    retire(old?.adapter,rev);
   }
   ctx.close=close;ctx.current=current;ctx.retire=retire;
   const subscription=configured?Native.AppState.addEventListener('change',state=>{if(state!=='active')close('background');}):null;
   return ()=>{
    ctx.live=false;++ctx.generation;subscription?.remove();committed.current=null;
    const old=ctx.active;ctx.active=null;
    if(ctx.attempt){ctx.attempt.cancelled=true;clearTimeout(ctx.attempt.timer);}
    if(old)retire(old.adapter,ctx.generation);
    if(life.current===ctx)life.current=null;
   };
  },[]);
  // Only handlers from the currently committed form may submit or edit it.
  // This prevents a delayed native press from reusing a retired password or
  // cancelling an unrelated later attempt. Invalidate before starting login.
  const form={};
  useLayoutEffect(()=>{committed.current=form;return ()=>{if(committed.current===form)committed.current=null;};});
  const formCurrent=()=>committed.current===form&&life.current?.live===true&&Native.AppState.currentState==='active';
  async function login(){
   const ctx=life.current,clean=email.trim();
   if(!configured||!formCurrent()||!ctx?.live||ctx.active||ctx.attempt||Native.AppState.currentState!=='active'||!clean||clean.length>254||!password||password.length>1024)return;
   committed.current=null;
   const rev=++ctx.generation,attempt={cancelled:false,timer:null};ctx.attempt=attempt;
   const secret=password;setPassword('');setBusy(true);setInfo('');
   let adapter;
   try{
    adapter=createLabAuth();
    if(typeof adapter?.signInWithPassword!=='function'||typeof adapter?.signOut!=='function')throw Error('INVALID_LAB_AUTH_ADAPTER');
    if(usedAdapters.current.has(adapter)){adapter=null;throw Error('REUSED_LAB_AUTH_ADAPTER');}
    usedAdapters.current.add(adapter);
    attempt.timer=setTimeout(()=>{if(ctx.current(rev))ctx.close('timeout');},15000);
    const result=await adapter.signInWithPassword({email:clean,password:secret});
    const session=sessionFrom(result);
    if(!ctx.current(rev)||attempt.cancelled||Native.AppState.currentState!=='active'){ctx.retire(adapter,ctx.generation);return;}
    if(!session){setInfo(t.failed);ctx.retire(adapter,rev);return;}
    // Store a stable, session-specific callback. Stale child events cannot
    // close a replacement session; tokens never enter text or logs.
    const next={adapter,session,onSessionEnd:reason=>{if(ctx.current(rev)&&ctx.active===next)ctx.close(reason);}};
    ctx.active=next;setEmail('');setBinding({session:next.session,onSessionEnd:next.onSessionEnd});
   }catch{if(ctx.current(rev))setInfo(t.failed);if(typeof adapter?.signOut==='function')ctx.retire(adapter,ctx.generation);}
   finally{
    clearTimeout(attempt.timer);
    if(ctx.attempt===attempt)ctx.attempt=null;
    if(ctx.live&&life.current===ctx)setBusy(false);
   }
  }
  const button=(label,onPress,disabled=false)=>h(TouchableOpacity,{style:[style.button,disabled&&{opacity:0.5}],disabled,accessibilityRole:'button',accessibilityState:{disabled},onPress},h(Text,{style:style.buttonText},label));
  if(binding)return h(Financial,binding);
  return h(View,{style:style.body},
   h(Text,{style:style.title,accessibilityRole:'header'},t.title),
   h(Text,{style:style.warning},t.warning),
   !configured?h(Text,{style:style.text},t.unavailable):h(View,{style:{gap:12}},
    h(TextInput,{style:style.input,accessibilityLabel:t.email,placeholder:t.email,autoCapitalize:'none',autoCorrect:false,keyboardType:'email-address',value:email,maxLength:254,editable:!busy,onChangeText:value=>{if(formCurrent()&&!busy&&typeof value==='string'&&value.length<=254)setEmail(value);}}),
    h(TextInput,{style:style.input,accessibilityLabel:t.password,placeholder:t.password,autoCapitalize:'none',autoCorrect:false,secureTextEntry:true,value:password,maxLength:1024,editable:!busy,onChangeText:value=>{if(formCurrent()&&!busy&&typeof value==='string'&&value.length<=1024)setPassword(value);}}),
    button(busy?t.busy:t.login,login,busy||!email.trim()||!password),
    busy?button(t.cancel,()=>{if(formCurrent()&&life.current?.attempt&&!life.current.attempt.cancelled)life.current.close('cancel');}):null),
   info?h(Text,{style:style.text,accessibilityLiveRegion:'polite'},info):null);
 };
}
module.exports={createCustomerGatewayAuthScreen};
