import React from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {buildThreePillarLocalPreview} from './scripts/proposals/mwd-three-pillar-local-preview.draft.js';

// DRAFT ONLY: unconnected, fixed examples for a future candidate.
// Do not import this into the frozen APK or enable a connected-mode switch.
function minor(cents) {
  if(!Number.isSafeInteger(cents)||cents<0)throw new Error('Invalid display money');
  return String(Math.floor(cents/100))+'.'+String(cents%100).padStart(2,'0');
}
function Item({name,children}) { return <Text style={s.text}>{name}: {children}</Text>; }
export default function OfflineThreePillarPreviews({locale='es'}) {
  const es=locale==='es';
  let data;
  try {
    if(!es&&locale!=='en')throw new Error('Unsupported locale');
    data=buildThreePillarLocalPreview();
    if(data.realMoney!==false||data.executable!==false||
      [data.pay,data.nexus,data.intelligence].some(x=>x.mode!=='DEMO'||x.executable!==false))
       throw new Error('Unsafe preview');
  } catch {
    return <Text testID="mwd_three_pillars_blocked" accessibilityRole="alert" style={s.notice}>
      {es?'Vista demostrativa bloqueada.':'DEMO preview blocked.'}
    </Text>;
  }
  const {pay,nexus,intelligence}=data;
  return <View style={s.container}>
    <Text accessibilityRole="header" testID="mwd_three_pillars_heading" style={s.heading}>
      {es?'Servicios futuros — ejemplos ficticios':'Future services — fictional examples'}
    </Text>
    <View style={s.card}>
      <Text accessibilityRole="header" testID="mwd_pay_demo_heading" style={s.heading}>Moneda Mundial Pay</Text>
      <Item name={es?'Borrador por correo (crédito ficticio)':'Email draft (fictional credit)'}>
        MWD {minor(pay.amountCents)}
      </Item>
      <Text testID="mwd_pay_demo_notice" style={s.notice}>
        {es?'Destinatario no verificado. No se envía ningún pago.':'Recipient not verified. No payment is sent.'}
      </Text>
    </View>
    <View style={s.card}>
      <Text accessibilityRole="header" testID="mwd_nexus_demo_heading" style={s.heading}>Moneda Mundial Nexus</Text>
      <Item name={es?'Solicitud ficticia':'Fictional request'}>USD {minor(nexus.requestedCents)}</Item>
      <Item name={es?'Aportes propuestos':'Proposed contributions'}>USD {minor(nexus.proposedCents)}</Item>
      <Item name={es?'Monto aún sin cubrir':'Uncovered amount'}>USD {minor(nexus.uncoveredCents)}</Item>
      <Text testID="mwd_nexus_demo_notice" style={s.notice}>
        {es?'Sin consentimiento real, fondos reservados ni cobros.':'No real consent, reserved funds or charges.'}
      </Text>
    </View>
    <View style={s.card}>
      <Text accessibilityRole="header" testID="mwd_intelligence_demo_heading" style={s.heading}>MW Intelligence</Text>
      <Item name={es?'Meta pendiente ficticia':'Fictional remaining goal'}>USD {minor(intelligence.remainingCents)}</Item>
      <Item name={es?'Ahorro mensual del ejemplo':'Example monthly savings'}>USD {minor(intelligence.monthlyCents)}</Item>
      <Item name={es?'Meses del ejemplo':'Example months'}>{intelligence.months}</Item>
      <Text testID="mwd_intelligence_demo_notice" style={s.notice}>
        {es?'Simulación ilustrativa; no asesoría personal ni acciones automáticas.':'Illustrative simulation; no personal advice or automatic actions.'}
      </Text>
    </View>
  </View>;
}
const s=StyleSheet.create({
  container:{gap:10},card:{gap:6,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8},
  heading:{color:'#fff',fontSize:16,fontWeight:'700'},text:{color:'#fff'},
  notice:{color:'#ffdc91',fontSize:13}
});
