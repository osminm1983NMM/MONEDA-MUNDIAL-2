import React from 'react';
import {Text,View,StyleSheet} from 'react-native';
const {buildDigitalPreview}=require('./mwd-digital-preview-projection.manual.cjs');
export default function MwdDigitalPreviewPanel(){
  const r=buildDigitalPreview();
  return <View style={s.card}>
    <Text style={s.heading}>Monedas digitales — DEMO</Text>
    <Text style={s.notice}>{r.notice}</Text>
    {r.mode==='SYNTHETIC'&&r.status==='SCENARIO_ONLY'&&r.realMoneyEnabled===false&&r.values
      ? <><Text>Moneda Mundial Digital: cobertura aritmética ficticia {r.values.arithmeticCovered?'suficiente':'insuficiente'}</Text>
      <Text>Redención pendiente simulada (centavos USD): {r.values.pendingUsdMinor}</Text>
      <Text>Coin Wins (nombre provisional): unidades reservadas ficticias {r.values.reservedUnits}</Text></>
      : <Text>Revisión pendiente. No se muestran importes ni unidades.</Text>}
  </View>;
}
const s=StyleSheet.create({card:{padding:16,borderWidth:1,borderColor:'#cbd5e1',borderRadius:12,gap:8},heading:{fontSize:18,fontWeight:'600'},notice:{fontSize:14,color:'#334155'}});
