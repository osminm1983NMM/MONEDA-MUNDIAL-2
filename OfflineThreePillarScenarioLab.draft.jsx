import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {buildPayExample,buildNexusExample,buildIntelligenceExample} from './scripts/proposals/mwd-interactive-pillar-examples.draft.js';

// FUTURE candidate only. Each card selects fixed fictional fixtures independently.
// No recipient entry, credentials, banking, persistence, advice or real actions.
const options={
  pay:[['email','Correo','Email'],['phone','Teléfono','Phone'],['invalid','Formato inválido','Invalid format']],
  nexus:[['partial','Cobertura parcial','Partial coverage'],['covered','Cobertura total','Full coverage'],['uncovered','Sin aportes','No contributions']],
  intelligence:[['standard','Presupuesto suficiente','Sufficient budget'],['gap','Brecha de ahorro','Savings gap'],['shortfall','Déficit mensual','Monthly shortfall']]
};
function minor(cents){
  if(!Number.isSafeInteger(cents)||cents<0)throw Error('Invalid fictional value');
  return String(Math.floor(cents/100))+'.'+String(cents%100).padStart(2,'0');
}
function read(builder,id,guard){
  try{
    const v=builder(id);
    if(v.mode!=='DEMO'||v.example!==id||v.executable!==false||v.realMoney!==false||!guard(v))throw Error('Unsafe example');
    return v;
  }catch{return null;}
}
function Item({id,name,children}){
 return <Text testID={id} style={s.text}>{name}: {children}</Text>;
}
function SelectExample({group,value,setValue,es}){
 return <View style={s.options}>
  {options[group].map(([id,spanish,english])=>
    <Pressable key={id} testID={'mwd_lab_choice_'+group+'_'+id}
      accessibilityRole="button" accessibilityLabel={es?spanish:english}
      accessibilityState={{selected:value===id}}
      onPress={()=>setValue(id)} style={[s.button,value===id&&s.selected]}>
      <Text style={s.buttonText}>{es?spanish:english}</Text>
    </Pressable>)}
 </View>;
}
function Blocked({group,es}){
 return <Text testID={'mwd_lab_'+group+'_blocked'} accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>
   {es?'Ejemplo bloqueado. No se ejecutó ninguna operación.':'Example blocked. No operation was performed.'}
 </Text>;
}
export default function OfflineThreePillarScenarioLab({locale='es'}){
 const [payChoice,setPayChoice]=useState('email');
 const [nexusChoice,setNexusChoice]=useState('partial');
 const [intelligenceChoice,setIntelligenceChoice]=useState('standard');
 const es=locale==='es';
 if(!es&&locale!=='en')return <Text testID="mwd_three_pillars_blocked" accessibilityRole="alert" style={s.notice}>DEMO preview blocked.</Text>;
 // A failed model never hides or authorizes another card.
 const pay=read(buildPayExample,payChoice,v=>v.recipientVerified===false&&v.submitted===false&&v.asset==='MWD'&&
   (v.inputAccepted===false?v.amountCents===null:v.inputAccepted===true&&Number.isSafeInteger(v.amountCents)&&v.amountCents>0));
 const nexus=read(buildNexusExample,nexusChoice,v=>v.realConsent===false&&v.fundsReserved===false&&v.currency==='USD'&&
   [v.requestedCents,v.proposedCents,v.uncoveredCents].every(n=>Number.isSafeInteger(n)&&n>=0)&&
   v.proposedCents+v.uncoveredCents===v.requestedCents);
 const intelligence=read(buildIntelligenceExample,intelligenceChoice,v=>v.individualizedAdvice===false&&v.automaticAction===false&&v.currency==='USD'&&
   [v.remainingCents,v.monthlyCents,v.availableCents,v.budgetShortfallCents,v.monthlyGapCents].every(n=>Number.isSafeInteger(n)&&n>=0)&&
   Number.isSafeInteger(v.months)&&v.months>0&&typeof v.feasibleUnderAssumptions==='boolean');
 return <View style={s.container}>
  <Text accessibilityRole="header" testID="mwd_three_pillars_heading" style={s.heading}>
    {es?'Servicios futuros — ejemplos ficticios':'Future services — fictional examples'}
  </Text>
  <View style={s.card}>
   <Text accessibilityRole="header" testID="mwd_pay_demo_heading" style={s.heading}>Moneda Mundial Pay</Text>
   <SelectExample group="pay" value={payChoice} setValue={setPayChoice} es={es}/>
   {!pay?<Blocked group="pay" es={es}/>:pay.inputAccepted?
     <Item id="mwd_lab_pay_amount" name={pay.kind==='email'?(es?'Borrador por correo (crédito ficticio)':'Email draft (fictional credit)'):(es?'Borrador por teléfono (crédito ficticio)':'Phone draft (fictional credit)')}>MWD {minor(pay.amountCents)}</Item>:
     <Text testID="mwd_lab_pay_invalid_notice" accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>
       {es?'Formato inválido. No se generó un borrador.':'Invalid format. No draft was generated.'}
     </Text>}
   <Text testID="mwd_pay_demo_notice" style={s.notice}>
     {es?'Destinatario no verificado. No se envía ningún pago.':'Recipient not verified. No payment is sent.'}
   </Text>
  </View>
  <View style={s.card}>
   <Text accessibilityRole="header" testID="mwd_nexus_demo_heading" style={s.heading}>Moneda Mundial Nexus</Text>
   <SelectExample group="nexus" value={nexusChoice} setValue={setNexusChoice} es={es}/>
   {!nexus?<Blocked group="nexus" es={es}/>:<>
     <Item id="mwd_lab_nexus_requested" name={es?'Solicitud ficticia':'Fictional request'}>USD {minor(nexus.requestedCents)}</Item>
     <Item id="mwd_lab_nexus_proposed" name={es?'Aportes propuestos':'Proposed contributions'}>USD {minor(nexus.proposedCents)}</Item>
     <Item id="mwd_lab_nexus_uncovered" name={es?'Monto aún sin cubrir':'Uncovered amount'}>USD {minor(nexus.uncoveredCents)}</Item>
   </>}
   <Text testID="mwd_nexus_demo_notice" style={s.notice}>
    {es?'Sin consentimiento real, fondos reservados ni cobros.':'No real consent, reserved funds or charges.'}
   </Text>
  </View>
  <View style={s.card}>
   <Text accessibilityRole="header" testID="mwd_intelligence_demo_heading" style={s.heading}>MW Intelligence</Text>
   <SelectExample group="intelligence" value={intelligenceChoice} setValue={setIntelligenceChoice} es={es}/>
   {!intelligence?<Blocked group="intelligence" es={es}/>:<>
     <Item id="mwd_lab_intelligence_goal" name={es?'Meta pendiente ficticia':'Fictional remaining goal'}>USD {minor(intelligence.remainingCents)}</Item>
     <Item id="mwd_lab_intelligence_monthly" name={es?'Ahorro mensual del ejemplo':'Example monthly savings'}>USD {minor(intelligence.monthlyCents)}</Item>
     <Item id="mwd_lab_intelligence_months" name={es?'Meses del ejemplo':'Example months'}>{intelligence.months}</Item>
     <Item id="mwd_lab_intelligence_available" name={es?'Disponible mensual ficticio':'Fictional monthly available'}>USD {minor(intelligence.availableCents)}</Item>
     <Item id="mwd_lab_intelligence_gap" name={es?'Brecha mensual de la meta':'Monthly goal gap'}>USD {minor(intelligence.monthlyGapCents)}</Item>
     <Item id="mwd_lab_intelligence_shortfall" name={es?'Déficit del presupuesto':'Budget shortfall'}>USD {minor(intelligence.budgetShortfallCents)}</Item>
     <Text testID="mwd_lab_intelligence_feasible" style={s.text}>
      {intelligence.feasibleUnderAssumptions?(es?'Meta viable en el ejemplo.':'Goal feasible in this example.'):(es?'Meta no viable con estos supuestos.':'Goal not feasible under these assumptions.')}
     </Text>
   </>}
   <Text testID="mwd_intelligence_demo_notice" style={s.notice}>
    {es?'Simulación ilustrativa; no asesoría personal ni acciones automáticas.':'Illustrative simulation; no personal advice or automatic actions.'}
   </Text>
  </View>
 </View>;
}
const s=StyleSheet.create({
 container:{gap:10},card:{gap:8,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8},
 heading:{color:'#fff',fontSize:16,fontWeight:'700'},text:{color:'#fff'},
 notice:{color:'#ffdc91',fontSize:13},options:{gap:6},
 button:{minHeight:48,padding:10,borderRadius:8,borderWidth:1,borderColor:'#5384b4',backgroundColor:'#235991',justifyContent:'center'},
 selected:{borderWidth:2,borderColor:'#b0d8ff',backgroundColor:'#19426d'},
 buttonText:{color:'#fff',fontWeight:'700',textAlign:'center'}
});
