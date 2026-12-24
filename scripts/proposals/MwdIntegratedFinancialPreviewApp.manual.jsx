import React from 'react';
import {ScrollView,StatusBar,StyleSheet,Text,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
const {buildFxPreview}=require('./mwd-fx-preview-projection.manual.cjs');
const {buildDigitalPreview}=require('./mwd-digital-preview-projection.manual.cjs');
// Separate candidate entry. Do not replace App.js or build without separate approval.
function IntegratedPreview(){
  let fx,digital;
  try{
    fx=buildFxPreview();digital=buildDigitalPreview();
    if(fx.mode!=='SYNTHETIC'||fx.realMoneyEnabled!==false||fx.status!=='FIXTURE_MATCH'||!fx.amounts||
       digital.mode!=='SYNTHETIC'||digital.realMoneyEnabled!==false||digital.status!=='SCENARIO_ONLY'||!digital.values)
      throw Error('preview not ready');
  }catch{
    return <View style={s.page}><Text style={s.title}>Moneda Mundial 2.0 — DEMO</Text>
      <Text>Revisión integral pendiente. No se muestran importes ni unidades.</Text>
      <Text>Sin dinero real ni operaciones financieras.</Text></View>;
  }
  return <ScrollView contentContainerStyle={s.page}>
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
export default function MwdIntegratedFinancialPreviewApp(){
  return <SafeAreaProvider><SafeAreaView style={s.root}>
    <StatusBar barStyle="dark-content"/><IntegratedPreview/>
  </SafeAreaView></SafeAreaProvider>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#fff'},page:{padding:24,gap:16},
  title:{fontSize:26,fontWeight:'700',color:'#14243a'},heading:{fontSize:18,fontWeight:'600'},
  card:{padding:16,borderWidth:1,borderColor:'#cbd5e1',borderRadius:12,gap:8},
  notice:{fontWeight:'600',color:'#334155'}});
