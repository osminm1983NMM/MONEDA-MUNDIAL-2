import React,{useState} from 'react';
import {ScrollView,StatusBar,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
const {buildTransparentQuoteView}=require('./mwd-transparent-quote-view.manual.cjs');
// Separate candidate entry. Do not replace App.js or build without separate approval.
function IntegratedPreview(){
  const [amount,setAmount]=useState('100.00');
  let fx,digital,scenario;
  try{
    const result=buildTransparentQuoteView(amount);
    if(result.mode!=='SYNTHETIC'||result.realMoneyEnabled!==false||result.networkEnabled!==false||result.persistenceEnabled!==false||result.status!=='READY_FOR_DEMO'||!result.historical||!result.digital||!result.scenario||result.historical.classification!=='HISTORICAL_FIXTURE'||result.scenario.classification!=='HYPOTHETICAL_QUOTE')
      throw Error('preview not ready');
    fx=result.historical;digital=result.digital;scenario=result.scenario;
  }catch{
    return <View style={s.page}><Text style={s.title}>Moneda Mundial 2.0 — DEMO</Text>
      <Text>Revisión integral pendiente. No se muestran importes ni unidades.</Text>
      <Text>Sin dinero real ni operaciones financieras.</Text></View>;
  }
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Moneda Mundial 2.0</Text>
    <Text style={s.notice}>DEMO — SIN DINERO REAL</Text>
    <View style={s.card}>
      <Text style={s.heading}>Remesas USD–HNL</Text>
      <Text>{fx.notice}</Text>
      <Text>Neto histórico ficticio: {fx.amounts.usd}</Text>
      <Text>Desembolso histórico ficticio bruto: {fx.amounts.hnl}</Text>
      <Text>{fx.recoveryNotice}</Text>
    </View>
    <View style={s.card}>
      <Text style={s.heading}>Simulador de remesas USD–HNL</Text>
      <Text style={s.notice}>Escenario ficticio independiente del historial</Text>
      <Text>Importe ficticio en USD (1.00 a 1000.00)</Text>
      <TextInput accessibilityLabel="Importe ficticio en dólares" value={amount}
        onChangeText={setAmount} keyboardType="decimal-pad" autoCorrect={false}
        autoCapitalize="none" style={s.input}/>
      <Text>Usa punto decimal, por ejemplo 100.00.</Text>
      <View accessibilityLiveRegion="polite">
        {scenario.status==='SCENARIO_ONLY' && scenario.amounts && scenario.rateVerified===false && scenario.rateSource==='SYNTHETIC_FIXTURE' && typeof scenario.rateLabel==='string' ? <View style={s.breakdown}>
          <Text>{scenario.rateLabel}</Text>
          <Text>Principal: {scenario.amounts.principal}</Text>
          <Text>Comisión ficticia: {scenario.amounts.fee}</Text>
          <Text>Total ficticio: {scenario.amounts.total}</Text>
          <Text>Destino ficticio: {scenario.amounts.destination}</Text>
        </View> : null}
        <Text style={s.notice}>{scenario.notice}</Text>
      </View>
      <Text>Sin envío, cobro, pago ni conversión real.</Text>
    </View>
    <View style={s.card}>
      <Text style={s.heading}>Moneda Mundial Digital</Text>
      <Text>Cobertura aritmética ficticia: {digital.values.arithmeticCovered?'Suficiente':'Insuficiente'}</Text>
      <Text>Redención pendiente simulada (centavos USD): {digital.values.pendingUsdMinor}</Text>
    </View>
    <View style={s.card}>
      <Text style={s.heading}>Coin Wins — nombre provisional</Text>
      <Text>Unidades reservadas ficticias: {digital.values.reservedUnits}</Text>
      <Text>{digital.notice}</Text>
    </View>
    <Text>Sin conexión financiera, sin persistencia y sin comprobantes de pago reales.</Text>
  </ScrollView>;
}
export default function MwdTransparentQuotePreviewApp(){
  return <SafeAreaProvider><SafeAreaView style={s.root}>
    <StatusBar barStyle="dark-content"/><IntegratedPreview/>
  </SafeAreaView></SafeAreaProvider>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#fff'},page:{padding:24,gap:16},
  title:{fontSize:26,fontWeight:'700',color:'#14243a'},heading:{fontSize:18,fontWeight:'600'},
  card:{padding:16,borderWidth:1,borderColor:'#cbd5e1',borderRadius:12,gap:8},
  input:{borderWidth:1,borderColor:'#526479',borderRadius:8,minHeight:48,padding:10,fontSize:20,color:'#14243a'},
  breakdown:{gap:8,paddingVertical:8},notice:{fontWeight:'600',color:'#334155'}});
