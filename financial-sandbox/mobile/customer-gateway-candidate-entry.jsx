// Separate financial candidate; stage copies this file to the repository root.
// The reviewed build configuration is intentionally disabled. No runtime URL,
// deep link, environment-variable override, or fallback to direct RPC.
import 'react-native-url-polyfill/auto';
import 'react-native-get-random-values';
import React from 'react';
import * as Native from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {fetch as expoFetch} from 'expo/fetch';
import {createClient} from '@supabase/supabase-js';
const {createCustomerGatewayAuthScreen}=require('./financial-sandbox/mobile/customer-gateway-auth-screen.js');
const {createLabAuthFactory}=require('./financial-sandbox/mobile/customer-lab-auth-adapter.cjs');
// Deliberate fail-closed constants: enabling requires separate reviewed code.
const approvedGatewayOrigin=null;
const publishableKey=null;
const createLabAuth=approvedGatewayOrigin!==null&&publishableKey!==null?
 createLabAuthFactory({createClient,publishableKey,fetchImpl:expoFetch}):undefined;
const Screen=createCustomerGatewayAuthScreen({React,Native,environment:'sandbox',approvedGatewayOrigin,expoFetch,createLabAuth,locale:'es'});
export default function App(){
 return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:'#09182a'}}>
  <Native.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:12}}>
   <Native.Text style={{color:'#f4cc81',fontWeight:'700'}}>CANDIDATA FINANCIERA · SOLO PRUEBAS · SIN DINERO REAL</Native.Text>
   <Screen/>
  </Native.ScrollView>
 </SafeAreaView></SafeAreaProvider>;
}
