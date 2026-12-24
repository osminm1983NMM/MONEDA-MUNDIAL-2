import React, {useMemo, useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';
const {previewSyntheticQuote}=require('./mwd-remittance-quote-input.manual.cjs');

// Standalone proposal; not imported by the approved DEMO entry point.
// No transfer button, persistence, provider access, account or real funds.
export default function MwdSyntheticQuoteInput(){
  const [amount,setAmount]=useState('100.00');
  const result=useMemo(()=>previewSyntheticQuote(amount),[amount]);
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Simulador de remesas USD–HNL</Text>
      <Text style={styles.warning}>DEMO — SIN DINERO REAL</Text>
      <Text style={styles.text}>Importe ficticio en USD (1.00 a 1000.00)</Text>
      <TextInput accessibilityLabel="Importe ficticio en dólares" value={amount}
        onChangeText={setAmount} maxLength={7} keyboardType="decimal-pad"
        autoCorrect={false} autoCapitalize="none" style={styles.input}/>
      <Text style={styles.text}>Usa punto decimal, por ejemplo 100.00.</Text>
      <View accessibilityLiveRegion="polite">
        {result.status==='SCENARIO_ONLY' && result.realMoneyEnabled===false && result.amounts ? (
          <View style={styles.result}>
            <Text style={styles.text}>Principal: {result.amounts.principal}</Text>
            <Text style={styles.text}>Comisión ficticia: {result.amounts.fee}</Text>
            <Text style={styles.text}>Total ficticio: {result.amounts.total}</Text>
            <Text style={styles.text}>Destino ficticio: {result.amounts.destination}</Text>
          </View>
        ) : null}
        <Text style={styles.warning}>{result.notice}</Text>
      </View>
      <Text style={styles.text}>Sin envío, cobro, pago ni conversión real.</Text>
    </View>
  );
}
const styles=StyleSheet.create({
  panel:{padding:16,gap:10,borderWidth:1,borderColor:'#526479',borderRadius:12,backgroundColor:'#fff'},
  title:{fontSize:19,fontWeight:'700',color:'#132b45'},
  warning:{fontSize:15,fontWeight:'600',color:'#7b3310'},
  text:{fontSize:16,color:'#172d42'},
  input:{borderWidth:1,borderColor:'#526479',borderRadius:8,minHeight:48,padding:10,fontSize:20,color:'#132b45'},
  result:{paddingVertical:10,gap:8}
});
