// Connected LAB rehearsal entry. No production endpoints, stored credentials,
// or financial mutations. The checked-in configuration is deliberately disabled.
import 'react-native-get-random-values';
import React,{useState,useCallback,useLayoutEffect} from 'react';
import * as Native from 'react-native';
import {fetch as expoFetch} from 'expo/fetch';
import {createSyntheticNativeTransport} from '../financial-sandbox/mobile/identity-financial-native-transport.draft.cjs';
import {createSyntheticFinancialHttpsClient} from '../financial-sandbox/mobile/identity-financial-https-client.draft.cjs';
import {createSyntheticFinancialAsyncHost} from '../financial-sandbox/mobile/identity-financial-async-host.draft.cjs';
import {createSyntheticFinancialAsyncScreen} from '../financial-sandbox/mobile/identity-financial-async-screen.draft.cjs';
import config from './lab-config.json';
import {createEntryGate} from './session-entry.cjs';
const {SafeAreaView,ScrollView,Text,TextInput,Button,AppState}=Native;
const Screen=createSyntheticFinancialAsyncScreen({React,Native,environment:'synthetic'});
function requestId(){
 const b=new Uint8Array(16);globalThis.crypto.getRandomValues(b);
 b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
function createHost(){
 if(config.enabled!==true)return null;
 try{
  const fetchImpl=createSyntheticNativeTransport({environment:'synthetic',explicitlyEnabled:true,
   approvedLabOrigin:config.origin,expoFetch});
  const client=createSyntheticFinancialHttpsClient({environment:'synthetic',approvedGatewayOrigin:'https://financial-lab.invalid',fetchImpl,nextRequestId:requestId});
  return createSyntheticFinancialAsyncHost({environment:'synthetic',client,clock:Date.now});
 }catch{return null;}
}
export default function App(){
 const [host]=useState(createHost);
 const [token,setToken]=useState(''),[session,setSession]=useState(null);
 // Each rendered form captures an epoch; delayed native events from
 // a previous form cannot enter credentials after closure or background.
 const [gate]=useState(()=>createEntryGate({isActive:()=>AppState.currentState==='active',clock:Date.now}));
 const [epoch,setEpoch]=useState(()=>gate.epoch());
 const end=useCallback(()=>{setEpoch(gate.reset());setToken('');setSession(null);},[gate]);
 useLayoutEffect(()=>{
  setEpoch(gate.epoch());
  const sub=AppState.addEventListener('change',s=>{if(s!=='active'){host?.closeLocal();end();}});
  return()=>{sub.remove();gate.reset();host?.closeLocal();};
 },[host,end,gate]);
 function changeToken(value,source){
  if(host&&gate.edit(value,source))setToken(value);
 }
 function start(source){
  if(!host)return;
  const next=gate.open(source);
  if(!next)return;
  // Local display lifetime is not server authentication.
  setSession(next);setToken('');
 }
 return <SafeAreaView style={{flex:1,backgroundColor:'#fff'}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:12}}>
   <Text style={{fontSize:22,fontWeight:'700'}}>Moneda Mundial | LAB conectado</Text>
   <Text>Solo consultas ficticias. No dinero real ni cuentas personales.</Text>
   {!host?<Text accessibilityRole="alert">Conexión desactivada: falta una configuración de laboratorio aprobada.</Text>:<>
    {!session&&<React.Fragment key={epoch}>
     <Text>Credencial temporal de laboratorio emitida por el operador</Text>
     <TextInput value={token} onChangeText={value=>changeToken(value,epoch)} secureTextEntry autoCorrect={false} autoCapitalize="none"
      autoComplete="off" importantForAutofill="no"
      maxLength={72} placeholder="Credencial de prueba" accessibilityLabel="Credencial temporal" style={{borderWidth:1,padding:12}}/>
     <Button title="Abrir sesión de prueba" disabled={!/^fixture-[a-f0-9]{64}$/.test(token)} onPress={()=>start(epoch)}/>
    </React.Fragment>}
    <Screen host={host} session={session} onSessionEnd={end}/>
   </>}
  </ScrollView>
 </SafeAreaView>;
}
