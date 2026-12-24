import React from 'react';
import {Text,View,StyleSheet} from 'react-native';
const {buildFxPreview}=require('./mwd-fx-preview-projection.manual.cjs');
export default function MwdFxPreviewPanel(){
  const r=buildFxPreview();
  return <View style={s.card}>
    <Text style={s.heading}>Remesas USD–HNL — DEMO</Text>
    <Text style={s.notice}>{r.notice}</Text>
    {r.mode==='SYNTHETIC'&&r.status==='FIXTURE_MATCH'&&r.realMoneyEnabled===false&&r.amounts
      ? <><Text>Neto histórico ficticio: {r.amounts.usd}</Text>
      <Text>Desembolso histórico ficticio bruto: {r.amounts.hnl}</Text>
      <Text style={s.notice}>{r.recoveryNotice}</Text></>
      : <Text>Revisión pendiente. No se muestran importes.</Text>}
  </View>;
}
const s=StyleSheet.create({card:{padding:16,borderWidth:1,borderColor:'#cbd5e1',borderRadius:12,gap:8},heading:{fontSize:18,fontWeight:'600'},notice:{fontSize:14,color:'#334155'}});
