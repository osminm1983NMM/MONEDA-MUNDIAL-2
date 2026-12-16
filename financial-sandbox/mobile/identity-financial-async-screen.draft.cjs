'use strict';
// Async React Native LAB candidate. Not mounted in App.js or an APK.
// Parent supplies stable synthetic session {token,expiresAtMs}, host and
// callback. No real credentials, native storage or server runtime imports.
// Local metadata does not prove auth; server authorizes each read.
const uuid = v => typeof v==='string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v!=='00000000-0000-0000-0000-000000000000';
const labels={
  es:{title:'Moneda Mundial | LAB',warning:'PRUEBA — SIN DINERO REAL',
    closed:'Sesión de prueba cerrada.',idle:'Selecciona una consulta de prueba.',loading:'Consultando…',
    wallet:'Consultar saldo digital',coin:'Consultar saldo Coin',order:'Identificador de remesa',
    receipt:'Identificador de conversión',readOrder:'Consultar remesa',
    readReceipt:'Consultar recibo',logout:'Cerrar sesión',error:'Consulta no disponible'},
  en:{title:'Moneda Mundial | LAB',warning:'TEST ONLY — NO REAL MONEY',
    closed:'Test session closed.',idle:'Choose a test read.',loading:'Reading…',
    wallet:'Read digital balance',coin:'Read Coin balance',order:'Remittance identifier',
    receipt:'Conversion identifier',readOrder:'Read remittance',
    readReceipt:'Read receipt',logout:'Sign out',error:'Read unavailable'}
};
const style={body:{padding:16,gap:12},title:{fontSize:22,fontWeight:'700'},
  warning:{fontSize:13,fontWeight:'700'},line:{fontSize:15},
  input:{borderWidth:1,borderColor:'#667085',borderRadius:8,padding:12},
  button:{padding:12,borderRadius:8,borderWidth:1,borderColor:'#667085'},
  disabled:{opacity:0.4}};
function createSyntheticFinancialAsyncScreen({React,Native,environment,locale='es'}={}) {
  if(environment!=='synthetic'||!['es','en'].includes(locale)||
      typeof React?.createElement!=='function'||typeof React?.useLayoutEffect!=='function'||
      typeof React?.useState!=='function'||typeof React?.useRef!=='function'||
      !Native?.View||!Native?.Text||!Native?.TextInput||!Native?.TouchableOpacity||
      typeof Native?.AppState?.addEventListener!=='function') throw Error('INVALID_SYNTHETIC_SCREEN');
  const h=React.createElement,{useLayoutEffect,useState,useRef}=React;
  const {View,Text,TextInput,TouchableOpacity,AppState}=Native,t=labels[locale];
  const safeView=v=>v?.mode==='synthetic'&&v.moneyActionsEnabled===false&&
    v.warning===t.warning&&['closed','idle','loading','ready','blocked','unavailable'].includes(v.state);
  return function SyntheticFinancialAsyncScreen({host=null,session=null,onSessionEnd}={}) {
    const run=useRef(null),[published,setPublished]=useState(null),[selection,setSelection]=useState(null);
    const canEnd=typeof onSessionEnd==='function';
    useLayoutEffect(()=>{
      setPublished(null);setSelection(null);
      if(!host||!session||typeof session!=='object'||!canEnd||
          !['replaceSession','current','read','clear','closeLocal','isCurrent'].every(k=>typeof host[k]==='function')) return;
      const ctx={host,session,onSessionEnd,order:'',quote:'',ended:false,request:null};
      run.current=ctx;
      let subscription=null,timer=null,live=true;
      function end(reason,notify=true){
        if(ctx.ended)return;
        ctx.ended=true;ctx.request=null;
        if(run.current===ctx)run.current=null;
        clearInterval(timer);try{subscription?.remove();}catch{}
        try{host.closeLocal();}catch{}
        if(live){setPublished(null);setSelection(null);}
        // Local closure is not proof of remote revocation.
        if(notify)try{onSessionEnd(reason);}catch{}
      }
      ctx.end=end;
      function publish(v){
        if(!live||ctx.ended||run.current!==ctx)return;
        if(AppState.currentState!=='active'){end('background');return;}
        if(!safeView(v)||v.state==='closed'){end('authorization_lost');return;}
        if(!host.isCurrent(v))return;
        setPublished({ctx,view:v});
      }
      ctx.publish=publish;
      try{
        if(AppState.currentState!=='active')end('background');
        else {
          subscription=AppState.addEventListener('change',s=>{if(s!=='active')end('background');});
          if(ctx.ended)subscription?.remove();
          else {
            publish(host.replaceSession(session));
            // Local display lease and expiry check only; no network polling.
            if(!ctx.ended)timer=setInterval(()=>{
              if(!live||ctx.ended||run.current!==ctx)return;
              try{publish(host.current());}catch{end('authorization_lost');}
            },250);
          }
        }
      }catch{end('session_unavailable');}
      return ()=>{live=false;end('unmount_or_replacement',false);};
    },[host,session,onSessionEnd,canEnd]);
    const ctx=run.current;
    const active=ctx!==null&&!ctx.ended&&ctx.host===host&&ctx.session===session&&
      ctx.onSessionEnd===onSessionEnd&&AppState.currentState==='active'&&
      published?.ctx===ctx&&safeView(published.view)&&published.view.state!=='closed';
    const order=active&&selection?.ctx===ctx?selection.order:'';
    const quote=active&&selection?.ctx===ctx?selection.quote:'';
    function guarded(work){
      if(!active||run.current!==ctx||ctx.ended||AppState.currentState!=='active')return;
      try{
        const v=host.current();
        if(!safeView(v)||v.state==='closed'){ctx.end('authorization_lost');return;}
        if(run.current===ctx&&!ctx.ended)work();
      }catch{ctx.end('session_unavailable');}
    }
    function select(key,value){
      guarded(()=>{
        if(typeof value!=='string'||value.length>36)return;
        ctx.request=null;
        ctx[key]=value.trim();
        ctx.publish(host.clear());
        setSelection({ctx,order:ctx.order,quote:ctx.quote});
      });
    }
    function invoke(action){
      guarded(()=>{
        let q={action};
        if(action==='READ_OWN_ORDER'){if(!uuid(ctx.order))return;q.orderId=ctx.order;}
        if(action==='READ_OWN_CONVERSION'){if(!uuid(ctx.quote))return;q.quoteId=ctx.quote;}
        const ticket=Object.freeze({});ctx.request=ticket;
        const task=host.read(Object.freeze(q));
        ctx.publish(host.current());
        Promise.resolve(task).then(result=>{
          if(run.current!==ctx||ctx.ended||ctx.request!==ticket)return;
          ctx.request=null;
          // A null result belongs to cancelled/obsolete work. Never render it.
          if(result!==null&&host.isCurrent(result))ctx.publish(result);
          else ctx.publish(host.current());
        }).catch(()=>{
          if(run.current===ctx&&!ctx.ended&&ctx.request===ticket)ctx.end('session_unavailable');
        });
      });
    }
    const button=(title,fn,disabled=false)=>h(TouchableOpacity,{
      style:[style.button,disabled&&style.disabled],disabled,accessibilityRole:'button',
      accessibilityState:{disabled},onPress:fn},h(Text,null,title));
    const field=(label,value,key)=>h(TextInput,{style:style.input,accessibilityLabel:label,
      placeholder:label,value,maxLength:36,autoCapitalize:'none',autoCorrect:false,
      onChangeText:v=>select(key,v)});
    const v=active?published.view:null;
    const detail=v?.state==='ready'&&typeof v.title==='string'&&Array.isArray(v.lines)&&
      v.lines.length<=5&&v.lines.every(l=>typeof l?.label==='string'&&typeof l?.value==='string')
      ?h(View,{accessibilityLiveRegion:'polite'},h(Text,{style:style.title},v.title),
        ...v.lines.map((l,i)=>h(Text,{key:i,style:style.line},l.label+': '+l.value)))
      :h(Text,{accessibilityLiveRegion:'polite'},v?.state==='idle'?t.idle:v?.state==='loading'?t.loading:
        typeof v?.message==='string'?v.message:t.error);
    return h(View,{style:style.body},h(Text,{style:style.title,accessibilityRole:'header'},t.title),
      h(Text,{style:style.warning},t.warning),!active?h(Text,null,t.closed):
      h(View,{style:{gap:10}},
        button(t.wallet,()=>invoke('READ_BALANCE'),v?.state==='loading'),button(t.coin,()=>invoke('READ_COIN_BALANCE'),v?.state==='loading'),
        field(t.order,order,'order'),button(t.readOrder,()=>invoke('READ_OWN_ORDER'),!uuid(order)||v?.state==='loading'),
        field(t.receipt,quote,'quote'),button(t.readReceipt,()=>invoke('READ_OWN_CONVERSION'),!uuid(quote)||v?.state==='loading'),
        detail,button(t.logout,()=>{if(run.current===ctx)ctx.end('logout');})));
  };
}
module.exports=Object.freeze({createSyntheticFinancialAsyncScreen});
