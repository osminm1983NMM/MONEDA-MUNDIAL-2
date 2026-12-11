'use strict';
// Candidate screen factory. Not mounted by the accepted APK or default stage.
// A future trusted LAB auth parent provides a stable session object
// {accessToken,expiresAt} (Unix seconds), null when signed out, and revokes
// the remote session on onSessionEnd. No DEMO token exchange or persistence.
// Build-owned gateway configuration must be reviewed before mounting.
// Parent must memoize session and onSessionEnd for this exact session; changing
// either closes the old controller before creating a new one. Parent must
// reject end notifications for obsolete sessions and revoke on unmount.
const {createCustomerGatewayHost}=require('./customer-gateway-host.cjs');
const {createPortfolioPanel}=require('./digital-coin-portfolio-panel.js');
const {createRemittanceStatusPanel}=require('./remittance-status-panel.js');
const {presentStatus}=require('../order-status-presentation.cjs');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const labels={
 es:{title:'Moneda Mundial | LAB Financiero',warning:'SOLO PRUEBAS · SIN DINERO REAL',closed:'Inicia una sesión autorizada del laboratorio.',unavailable:'Servicio financiero no conectado.',verifying:'Verificando sesión…',history:'Historial general no disponible.',order:'Identificador de remesa de prueba',logout:'Cerrar sesión'},
 en:{title:'Moneda Mundial | Financial LAB',warning:'TEST ONLY · NO REAL MONEY',closed:'Sign in to an authorized laboratory account.',unavailable:'Financial service not connected.',verifying:'Verifying session…',history:'General history unavailable.',order:'Test remittance ID',logout:'Sign out'}
};
function createCustomerGatewayScreen({React,Native,environment,approvedGatewayOrigin=null,expoFetch,locale='es'}={}){
 if(environment!=='sandbox'||!['es','en'].includes(locale)||typeof React?.createElement!=='function'||!Native?.AppState)throw Error('INVALID_SCREEN');
 const {useLayoutEffect,useState,useRef}=React,{View,Text,TextInput,TouchableOpacity}=Native,h=React.createElement;
 const Wallet=createPortfolioPanel(React,Native),Remittance=createRemittanceStatusPanel(React,Native);
 const t=labels[locale],configured=approvedGatewayOrigin!==null;
 const style={body:{padding:16,gap:12},title:{fontSize:22,fontWeight:'700',color:'#fff'},warning:{color:'#f4cc81',fontWeight:'700'},text:{color:'#d4e0f1',fontSize:15},input:{color:'#fff',borderWidth:1,borderColor:'#36506f',padding:12,borderRadius:8},button:{padding:14,backgroundColor:'#276af1',borderRadius:8},buttonText:{color:'#fff',textAlign:'center',fontWeight:'700'}};
 const label=(value,extra={})=>h(Text,{style:style.text,...extra},value);
 const validSession=s=>s!==null&&typeof s?.accessToken==='string'&&Number.isSafeInteger(s.expiresAt)&&s.expiresAt*1000>Date.now();
 return function CustomerGatewayScreen({session=null,onSessionEnd}={}){
  const [published,setPublished]=useState(null),[selection,setSelection]=useState(null);
  const run=useRef(null);
  const canEnd=typeof onSessionEnd==='function';
  // Retire the old controller before the committed screen can accept events.
  // Clearing state on every dependency transition also releases old snapshots
  // when the parent removes its session without calling our logout button.
  useLayoutEffect(()=>{
   setPublished(null);setSelection(null);
   if(!configured||session===null||!canEnd)return;
   let live=true,ended=false,timer,subscription,host=null;
   const ctx={session,host:null,order:''};run.current=ctx;
   function end(reason){
    if(!live||ended)return;
    ended=true;if(run.current===ctx)run.current=null;clearTimeout(timer);subscription?.remove();subscription=null;
    host?.dispose();setPublished(null);setSelection(null);
    // No credentials or private payload in notification. Remote revocation is
    // the parent auth adapter's responsibility; local state is already closed.
    try{onSessionEnd(reason);}catch{}
   }
   ctx.end=end;
   try{
    if(!validSession(session)||Native.AppState.currentState!=='active')throw Error('SESSION_UNAVAILABLE');
    host=createCustomerGatewayHost({environment,approvedGatewayOrigin,locale,fetchImpl:expoFetch,
     onChange:snapshot=>{if(live&&!ended&&run.current===ctx)setPublished({ctx,snapshot});},
     onSessionLoss:()=>end('authorization_lost')});
    ctx.host=host;
    subscription=Native.AppState.addEventListener('change',state=>{if(state!=='active')end('background');});
    if(ended){subscription?.remove();subscription=null;}
    function expiry(){
     if(!live||ended)return;
     const remaining=session.expiresAt*1000-Date.now();
     if(remaining<=0)end('expired');
     else timer=setTimeout(expiry,Math.min(remaining,2147483647));
    }
    expiry();
    if(Native.AppState.currentState!=='active')end('background');
    if(!ended)void host.replaceSession(session.accessToken).catch(()=>end('authorization_lost'));
   }catch{end('session_unavailable');}
   return ()=>{live=false;ended=true;if(run.current===ctx)run.current=null;clearTimeout(timer);subscription?.remove();host?.dispose();};
  },[session,onSessionEnd,canEnd]);
  // A changed session prop hides old views before the effect has run.
  const ctx=run.current,snapshot=published?.snapshot;
  const current=configured&&typeof onSessionEnd==='function'&&validSession(session)&&Native.AppState.currentState==='active'&&ctx!==null&&ctx.session===session&&published?.ctx===ctx&&ctx.host?.isCurrent(snapshot);
  const verified=current&&snapshot.navigation.sessionState==='verified';
  const order=ctx!==null&&selection?.ctx===ctx?selection.value:'';
  const can=id=>verified&&snapshot.navigation.services.some(s=>s.id===id&&s.canOpenReadOnlyView===true);
  const validOrder=can('remittances')&&uuid.test(order);
  const invoke=(service,id)=>{
   if(!verified||!ctx||run.current!==ctx||!validSession(session)||Native.AppState.currentState!=='active'||!ctx.host?.isCurrent(snapshot))return;
   if(service==='remittances'&&ctx.order!==id)return;
   void ctx.host.refresh(snapshot,service,id);
  };
  const select=value=>{
   if(!verified||!ctx||run.current!==ctx||!validSession(session)||Native.AppState.currentState!=='active'||typeof value!=='string'||value.length>36)return;
   const now=ctx.host.current();
   if(now.revision!==snapshot.revision||now.navigation.sessionState!=='verified')return;
   ctx.order=value.trim();ctx.host.clearRemittance(now);setSelection({ctx,value:ctx.order});
  };
  let remittance={state:'idle'};
  if(validOrder){
   const view=snapshot.views.remittances;
   try{remittance=view.state==='ready'?view.value.orderId===order?{state:'ready',value:presentStatus(view.value,locale)}:{state:'idle'}:view;}catch{remittance={state:'error',code:'UNAVAILABLE'};}
  }
  const wallet=can('wallet')?snapshot.views.wallet:null;
  // Both wallet and digital_coin refer to the same dated portfolio; present
  // once, not as separate balances that could be added together.
  return h(View,{style:style.body},
   h(Text,{style:style.title,accessibilityRole:'header'},t.title),
   h(Text,{style:style.warning},t.warning),
   !configured?label(t.unavailable):!verified?label(current&&snapshot.navigation.sessionState==='verifying'?t.verifying:t.closed,{accessibilityLiveRegion:'polite'}):
   h(View,{key:snapshot.revision,style:{gap:12}},
    can('wallet')?h(Wallet,{enabled:true,revision:snapshot.revision,view:{...wallet,enabled:true,revision:snapshot.revision},locale,requireSnapshot:true,onRefresh:()=>invoke('wallet')}):null,
    label(t.history),
    can('remittances')?h(View,null,
     h(TextInput,{style:style.input,accessibilityLabel:t.order,placeholder:t.order,placeholderTextColor:'#a7b7cb',autoCapitalize:'none',autoCorrect:false,value:order,maxLength:36,onChangeText:select}),
     h(Remittance,{enabled:validOrder,orderId:validOrder?order:null,selectionRequired:!validOrder,selectionRevision:snapshot.revision,view:remittance,locale,onRefresh:id=>invoke('remittances',id)})):null,
    h(TouchableOpacity,{style:style.button,accessibilityRole:'button',onPress:()=>{if(run.current===ctx)ctx.end('logout');}},h(Text,{style:style.buttonText},t.logout))));
 };
}
module.exports={createCustomerGatewayScreen};
