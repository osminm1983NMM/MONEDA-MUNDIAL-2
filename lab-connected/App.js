// Connected LAB rehearsal entry. No production endpoints, stored credentials,
// or financial mutations. The checked-in configuration is deliberately disabled.
import 'react-native-get-random-values';
import React,{useState,useCallback,useLayoutEffect,useRef} from 'react';
import * as Native from 'react-native';
import {fetch as expoFetch} from 'expo/fetch';
import {createSyntheticNativeTransport} from '../financial-sandbox/mobile/identity-financial-native-transport.draft.cjs';
import {createSyntheticFinancialHttpsClient} from '../financial-sandbox/mobile/identity-financial-https-client.draft.cjs';
import {createSyntheticFinancialAsyncHost} from '../financial-sandbox/mobile/identity-financial-async-host.draft.cjs';
import {createSyntheticFinancialAsyncScreen} from '../financial-sandbox/mobile/identity-financial-async-screen.draft.cjs';
import config from './lab-config.json';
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
 // Synchronous entry guards: React state is a render snapshot, not a lock.
 const draft=useRef(''),opening=useRef(false);
 const end=useCallback(()=>{draft.current='';opening.current=false;setToken('');setSession(null);},[]);
 const changeToken=useCallback(value=>{
  if(opening.current||AppState.currentState!=='active'||typeof value!=='string'||value.length>72)return;
  draft.current=value;setToken(value);
 },[]);
 useLayoutEffect(()=>{
  const sub=AppState.addEventListener('change',s=>{if(s!=='active'){host?.closeLocal();end();}});
  return()=>{sub.remove();draft.current='';opening.current=false;host?.closeLocal();};
 },[host,end]);
 function start(){
  const credential=draft.current;
  if(!host||opening.current||AppState.currentState!=='active'||!/^fixture-[a-f0-9]{64}$/.test(credential))return;
  opening.current=true;draft.current='';
  // A local display lifetime is not server authentication. Every request
  // must be independently authorized; server expiry may occur earlier.
  setSession(Object.freeze({token:credential,expiresAtMs:Date.now()+60000}));setToken('');
 }
 return <SafeAreaView style={{flex:1,backgroundColor:'#fff'}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:12}}>
   <Text style={{fontSize:22,fontWeight:'700'}}>Moneda Mundial | LAB conectado</Text>
   <Text>Solo consultas ficticias. No dinero real ni cuentas personales.</Text>
   {!host?<Text accessibilityRole="alert">Conexión desactivada: falta una configuración de laboratorio aprobada.</Text>:<>
    {!session&&<>
     <Text>Credencial temporal de laboratorio emitida por el operador</Text>
     <TextInput value={token} onChangeText={changeToken} secureTextEntry autoCorrect={false} autoCapitalize="none"
      autoComplete="off" importantForAutofill="no"
      maxLength={72} placeholder="Credencial de prueba" accessibilityLabel="Credencial temporal" style={{borderWidth:1,padding:12}}/>
     <Button title="Abrir sesión de prueba" disabled={!/^fixture-[a-f0-9]{64}$/.test(token)} onPress={start}/>
    </>}
    <Screen host={host} session={session} onSessionEnd={end}/>
   </>}
  </ScrollView>
 </SafeAreaView>;
}
