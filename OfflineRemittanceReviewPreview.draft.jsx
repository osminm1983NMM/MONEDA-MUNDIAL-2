import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {createLocalRemittanceReviewSession} from './remittances/quoteReviewSession.draft.js';

// DRAFT UI adapter for a future offline remittance candidate; not imported by any
// frozen application entry. No submit RPC, user identity, real consent or settlement.
const FIXTURE_ID='10000000-0000-4000-8000-000000000010';
const allowedStates=new Set(['EMPTY','REVIEW','ACKNOWLEDGED','CONSUMED','EXPIRED','INVALIDATED']);
function centsText(value){
  if(!Number.isSafeInteger(value)||value<0)throw Error('Invalid fictional amount');
  return String(Math.floor(value/100))+'.'+String(value%100).padStart(2,'0');
}
// Every displayed detail comes from the immutable review session. Missing or
// incompatible details never enable the local acknowledgment controls.
function reviewDisclosure(view){
  const q=view?.quote,r=view?.recipient;
  if(!q||!r||q.mode!=='DEMO'||q.executable!==false||q.source!=='USD'||q.destination!=='HNL'||
     typeof r.recipientCode!=='string'||!/^[A-Za-z0-9_-]{4,64}$/.test(r.recipientCode)||
     r.country!=='HN'||!['CASH_PICKUP','BANK_DEPOSIT'].includes(r.deliveryMethod)||
     ![q.principalCents,q.feeCents,q.totalCents,q.recipientCentavos,q.rateNumerator,q.rateDenominator].every(Number.isSafeInteger)||
     q.principalCents<=0||q.feeCents<0||q.recipientCentavos<=0||q.rateNumerator<=0||q.rateDenominator<=0||
     q.principalCents+q.feeCents!==q.totalCents)return null;
  return {q,r,rate:q.rateDenominator===1?String(q.rateNumerator):q.rateNumerator+'/'+q.rateDenominator};
}
function Action({id,title,onPress,disabled}){
  return <Pressable testID={id} accessibilityRole="button" accessibilityState={{disabled}}
    disabled={disabled} onPress={onPress} style={[s.button,disabled&&s.disabled]}>
    <Text style={s.buttonText}>{title}</Text>
  </Pressable>;
}
export default function OfflineRemittanceReviewPreview({locale='es',amountMinor='10000',quotePending=false,revision=0}){
  const es=locale==='es';
  const valid=(locale==='es'||locale==='en')&&typeof amountMinor==='string'&&/^[1-9][0-9]{2,5}$/.test(amountMinor)&&
    Number(amountMinor)>=100&&Number(amountMinor)<=100000&&quotePending===false&&Number.isSafeInteger(revision)&&revision>=0;
  const contextKey=valid?revision+':'+amountMinor:'BLOCKED';
  const sessionRef=useRef(null);
  const contextRef=useRef(null);
  const [view,setView]=useState(null);
  const [notice,setNotice]=useState(null);
  function current(){
    if(contextRef.current!==contextKey||!sessionRef.current){
      if(sessionRef.current)sessionRef.current.reset();
      sessionRef.current=createLocalRemittanceReviewSession();
      contextRef.current=contextKey;
    }
    return sessionRef.current;
  }
  useEffect(()=>{
    current();setView(null);setNotice(null);
    return ()=>{if(sessionRef.current)sessionRef.current.reset();};
  },[contextKey]);
  useEffect(()=>{
    if(!valid||!view||!['REVIEW','ACKNOWLEDGED'].includes(view.state))return;
    const timer=setInterval(()=>{
      if(contextRef.current!==contextKey)return;
      try{
        const next=current().snapshot(Date.now());
        setView(next);
      }catch{setView(null);setNotice('INVALIDATED');}
    },1000);
    return ()=>clearInterval(timer);
  },[contextKey,valid,view?.state]);
  const safeView=view&&contextRef.current===contextKey&&allowedStates.has(view.state)&&view.mode==='DEMO'&&view.requiresServerVerification===true&&view.executable===false?view:null;
  const state=safeView?.state||'EMPTY';
  const details=reviewDisclosure(safeView);
  function run(kind){
    if(!valid)return;
    if(kind==='ACK'&&(state!=='REVIEW'||!details))return;
    if(kind==='CONSUME'&&(state!=='ACKNOWLEDGED'||!details))return;
    const session=current();
    try{
      if(kind==='OPEN'){
        setView(session.open({
          requestId:FIXTURE_ID,
          recipient:{recipientCode:'demo_hn_local',country:'HN',deliveryMethod:'CASH_PICKUP'},
          quoteInput:{principalCents:Number(amountMinor),feeCents:200,rateNumerator:25,rateDenominator:1}
        },Date.now()));
        setNotice(null);
      }else if(kind==='ACK'){
        setView(session.acknowledge(Date.now(),true));setNotice(null);
      }else if(kind==='CONSUME'){
        const result=session.consumeLocalReview(Date.now());
        if(result.executable!==false||result.realConsent!==false||result.requiresServerAuthorization!==true)throw Error('Unsafe result');
        setView(session.snapshot(Date.now()));setNotice('CONSUMED');
      }
    }catch{session.reset();setView(null);setNotice('INVALIDATED');}
  }
  return <View style={s.card}>
    <Text testID="mwd_review_control_heading" accessibilityRole="header" style={s.heading}>
      {es?'Revisión de cotización DEMO':'DEMO quote review'}
    </Text>
    <Text testID="mwd_review_control_boundary" style={s.notice}>
      {es?'Solo revisión local, sin autorización de pago ni consentimiento real.':'Local review only, no payment authorization or real consent.'}
    </Text>
    <Action id="mwd_review_control_open" title={es?'Revisar cotización':'Review quote'} disabled={!valid} onPress={()=>run('OPEN')}/>
    {details&&<View style={s.disclosure}>
      <Text testID="mwd_review_control_recipient" style={s.text}>
        {es?'Destinatario ficticio':'Fictional recipient'}: {details.r.recipientCode} · HN
      </Text>
      <Text testID="mwd_review_control_delivery" style={s.text}>
        {es?'Método de entrega':'Delivery method'}: {details.r.deliveryMethod==='CASH_PICKUP'?(es?'Retiro en efectivo':'Cash pickup'):(es?'Depósito bancario':'Bank deposit')}
      </Text>
      <Text testID="mwd_review_control_amounts" style={s.text}>
        {es?'Envío':'Send'}: USD {centsText(details.q.principalCents)} · {es?'Comisión':'Fee'}: USD {centsText(details.q.feeCents)}
      </Text>
      <Text testID="mwd_review_control_rate" style={s.text}>
        {es?'Tipo de cambio ficticio':'Fictional exchange rate'}: 1 USD = {details.rate} HNL
      </Text>
      <Text testID="mwd_review_control_quote" style={s.text}>
        USD {centsText(details.q.totalCents)} | HNL {centsText(details.q.recipientCentavos)}
      </Text>
    </View>}
    {['REVIEW','ACKNOWLEDGED'].includes(state)&&!details&&<Text testID="mwd_review_control_missing_details" accessibilityRole="alert" style={s.notice}>
      {es?'Revisión bloqueada: faltan detalles de la cotización ficticia.':'Review blocked: fictional quote details are unavailable.'}
    </Text>}
    {['REVIEW','ACKNOWLEDGED'].includes(state)&&<Text testID="mwd_review_control_remaining" style={s.text}>
      {es?'Vence en':'Expires in'} {Math.ceil((safeView?.remainingMs||0)/1000)} s
    </Text>}
    <Action id="mwd_review_control_ack" title={es?'Aceptar revisión ficticia':'Acknowledge fictional review'} disabled={!valid||state!=='REVIEW'||!details} onPress={()=>run('ACK')}/>
    <Action id="mwd_review_control_consume" title={es?'Cerrar revisión DEMO':'Complete DEMO review'} disabled={!valid||state!=='ACKNOWLEDGED'||!details} onPress={()=>run('CONSUME')}/>
    {state==='EXPIRED'&&<Text testID="mwd_review_control_expired" accessibilityRole="alert" style={s.notice}>{es?'Revisión vencida. Abre una nueva.':'Review expired. Open a new review.'}</Text>}
    {notice==='INVALIDATED'&&<Text testID="mwd_review_control_invalid" accessibilityRole="alert" style={s.notice}>{es?'Revisión invalidada. Abre una nueva.':'Review invalidated. Open a new review.'}</Text>}
    {notice==='CONSUMED'&&state==='CONSUMED'&&<Text testID="mwd_review_control_consumed" style={s.notice}>{es?'Revisión local concluida. No se realizó ningún pago.':'Local review completed. No payment was made.'}</Text>}
  </View>;
}
const s=StyleSheet.create({card:{gap:8,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8},
 disclosure:{gap:4},heading:{color:'#fff',fontSize:16,fontWeight:'700'},text:{color:'#fff'},notice:{color:'#ffdc91'},
 button:{backgroundColor:'#235991',borderRadius:8,minHeight:48,justifyContent:'center',padding:10},
 disabled:{backgroundColor:'#38485d'},buttonText:{color:'#fff',fontWeight:'700',textAlign:'center'}});
