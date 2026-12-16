// Standalone OFFLINE UI rehearsal; never replaces the existing DEMO App.js.
// All balances and receipts below are invented, not connected to Supabase.
import React, {useState, useRef, useCallback, useEffect} from 'react';
import * as Native from 'react-native';
import {createSyntheticFinancialAsyncHost} from '../financial-sandbox/mobile/identity-financial-async-host.draft.cjs';
import {createSyntheticFinancialAsyncScreen} from '../financial-sandbox/mobile/identity-financial-async-screen.draft.cjs';
const {View,Text,Button,ScrollView,SafeAreaView,AppState}=Native;
const Screen=createSyntheticFinancialAsyncScreen({React,Native,environment:'synthetic'});
const orderId='10000000-0000-4000-8000-000000000011';
const quoteId='10000000-0000-4000-8000-000000000012';
const denied=Object.freeze({ok:false,code:'DENIED'});
const client=Object.freeze({async read(token,q,signal){
 if(signal.aborted||!/^fixture-local-[1-9][0-9]*$/.test(token))return denied;
 const ok=(kind,value)=>({ok:true,mode:'synthetic',kind,value:{mode:'sandbox',...value}});
 if(q.action==='READ_BALANCE')return ok('wallet',{asset:'DIGITAL_TEST',availableMinor:'1000',reservedMinor:'200',totalMinor:'1200'});
 if(q.action==='READ_COIN_BALANCE')return ok('digital_coin',{asset:'COIN_TEST',availableMinor:'5000',reservedMinor:'100',totalMinor:'5100'});
 if(q.action==='READ_OWN_ORDER'&&q.orderId===orderId)return ok('remittance',{orderId,status:'paid',
  source:{currency:'USD',principalMinor:'1000',feeMinor:'100',totalMinor:'1100'},
  destination:{currency:'HNL',amountMinor:'25000'},acceptedAt:'2000-01-01T00:00:00.000Z'});
 if(q.action==='READ_OWN_CONVERSION'&&q.quoteId===quoteId)return ok('conversion',{quoteId,direction:'digital_to_coin',digitalMinor:'100',coinMinor:'200',state:'confirmed'});
 return denied;
}});
export default function App(){
 const [session,setSession]=useState(null);
 const [host]=useState(()=>createSyntheticFinancialAsyncHost({environment:'synthetic',client,clock:Date.now}));
 const seq=useRef(0);
 const end=useCallback(()=>setSession(null),[]);
 useEffect(()=>()=>host.closeLocal(),[host]);
 function start(){
  if(AppState.currentState!=='active'||session||seq.current>=1000)return;
  setSession(Object.freeze({token:'fixture-local-'+(++seq.current),expiresAtMs:Date.now()+300000}));
 }
 return <SafeAreaView style={{flex:1,backgroundColor:'#fff'}}>
  <ScrollView contentContainerStyle={{padding:16,gap:12}}>
   <Text style={{fontSize:19,fontWeight:'700'}}>Ensayo local de interfaz financiera</Text>
   <Text>Sin conexión al servidor. Sin cuenta real. No permite transferir ni convertir dinero.</Text>
   {!session&&<Button title="Iniciar sesión ficticia local" onPress={start}/>}
   {session&&<View style={{gap:4}}>
    <Text>Remesa ficticia:</Text><Text selectable>{orderId}</Text>
    <Text>Conversión ficticia:</Text><Text selectable>{quoteId}</Text>
   </View>}
   <Screen host={host} session={session} onSessionEnd={end}/>
  </ScrollView>
 </SafeAreaView>;
}
