import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
const {projectStableAssetExample,projectVariableAssetExample}=require('./scripts/proposals/mwd-asset-example-projection.draft.cjs');

// Future candidate only: isolated fictional fixtures, not operations or account balances.
const choices={
 stable:[['request','Solicitud ficticia','Fictional request'],['shortfall','Déficit de reserva','Reserve shortfall'],
   ['cancellation','Cancelación ficticia','Fictional cancellation'],['settlement','Liquidación simulada','Modeled settlement']],
 variable:[['reserve','Reserva de ejemplo','Example allocation'],['ceiling','Límite alcanzado','Ceiling reached'],
   ['overlimit','Exceso del límite','Over ceiling'],['release','Liberación de ejemplo','Example release']]
};
function integer(value){return typeof value==='string'&&value.length>=1&&value.length<=30&&
 !/[^0-9]/.test(value)&&(value.length===1||value[0]!=='0');}
function usd(minor){
 if(!integer(minor)||minor.length>9)throw Error('invalid fictional USD amount');
 const p=minor.padStart(3,'0');
 return 'USD '+p.slice(0,-2)+'.'+p.slice(-2);
}
function read(builder,choice,guard){
 try{
  const data=builder(choice);
  if(data.mode!=='SYNTHETIC'||data.example!==choice||data.executed!==false||data.realMoney!==false||
   data.remittanceEffectsAuthorized!==false||typeof data.blockedByModel!=='boolean'||!guard(data))throw Error('unsafe example');
  return data;
 }catch{return null;}
}
function stableSafe(v){
 return integer(v.exampleAmountUsdMinor)&&v.exampleAmountUsdMinor!=='0'&&v.exampleAmountUsdMinor.length<=9&&
  ['REQUEST','CANCEL','SIMULATE_SETTLEMENT'].includes(v.action)&&
  (!v.blockedByModel||v.action==='SIMULATE_SETTLEMENT')&&
  v.actualReservesVerified===false&&v.reserveVerified===false&&v.issuanceAuthorized===false&&
  v.redemptionAuthorized===false&&v.paymentAuthorized===false&&v.tokenBurnAuthorized===false&&
  [v.before,v.after].every(r=>r&&typeof r.arithmeticCovered==='boolean'&&
   [r.outstandingUsdMinor,r.eligibleReserveUsdMinor,r.pendingRedemptionUsdMinor,r.shortfallUsdMinor].every(n=>integer(n)&&n.length<=9));
}
function variableSafe(v){
 return integer(v.exampleUnits)&&v.exampleUnits!=='0'&&['RESERVE','RELEASE'].includes(v.action)&&
  (!v.blockedByModel||v.action==='RESERVE')&&
  v.actualSupplyVerified===false&&v.issuanceAuthorized===false&&v.transferAuthorized===false&&v.marketPriceVerified===false&&
  [v.before,v.after].every(r=>r&&[r.maxUnits,r.issuedUnits,r.reservedUnits,r.unallocatedUnits].every(integer));
}
function Choice({group,value,setValue,es}){
 return <View style={s.options}>
  {choices[group].map(([id,spanish,english])=>
   <Pressable key={id} testID={'mwd_asset_choice_'+group+'_'+id} accessibilityRole="button"
    accessibilityLabel={es?spanish:english} accessibilityState={{selected:value===id}}
    style={[s.button,value===id&&s.selected]} onPress={()=>setValue(id)}>
    <Text style={s.buttonText}>{es?spanish:english}</Text>
   </Pressable>)}
 </View>;
}
function Item({id,name,children}){return <Text testID={id} style={s.text}>{name}: {children}</Text>;}
function Blocked({id,es}){return <Text testID={id} accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>
 {es?'Ejemplo no disponible. No se ejecutó ninguna operación.':'Example unavailable. No operation was performed.'}
 </Text>;}
export default function OfflineDigitalAssetScenarioLab({locale='es'}){
 const [stableChoice,setStableChoice]=useState('request');
 const [variableChoice,setVariableChoice]=useState('reserve');
 const es=locale==='es';
 if(!es&&locale!=='en')return <Blocked id="mwd_assets_blocked" es={false}/>;
 const stable=read(projectStableAssetExample,stableChoice,stableSafe);
 const variable=read(projectVariableAssetExample,variableChoice,variableSafe);
 return <View style={s.container}>
  <Text testID="mwd_assets_heading" accessibilityRole="header" style={s.heading}>{es?'Monedas digitales — simulación independiente':'Digital assets — independent simulation'}</Text>
  <View style={s.card}>
   <Text testID="mwd_stable_heading" accessibilityRole="header" style={s.heading}>Moneda Mundial Digital</Text>
   <Choice group="stable" value={stableChoice} setValue={setStableChoice} es={es}/>
   {!stable?<Blocked id="mwd_asset_stable_unavailable" es={es}/>:<>
    <Item id="mwd_asset_stable_amount" name={es?'Monto ficticio':'Fictional amount'}>{usd(stable.exampleAmountUsdMinor)}</Item>
    <Item id="mwd_asset_stable_liability" name={es?'Obligaciones del ejemplo':'Example liabilities'}>{usd(stable.after.outstandingUsdMinor)}</Item>
    <Item id="mwd_asset_stable_reserve" name={es?'Reserva del ejemplo':'Example reserve'}>{usd(stable.after.eligibleReserveUsdMinor)}</Item>
    <Item id="mwd_asset_stable_pending" name={es?'Redención pendiente ficticia':'Fictional pending redemption'}>{usd(stable.before.pendingRedemptionUsdMinor)} → {usd(stable.after.pendingRedemptionUsdMinor)}</Item>
    <Item id="mwd_asset_stable_shortfall" name={es?'Déficit ficticio':'Fictional shortfall'}>{usd(stable.after.shortfallUsdMinor)}</Item>
    <Text testID="mwd_asset_stable_coverage" style={s.text}>
     {stable.after.arithmeticCovered?(es?'Cobertura suficiente en el ejemplo.':'Sufficient coverage in the example.'):(es?'Cobertura insuficiente en el ejemplo.':'Insufficient coverage in the example.')}
    </Text>
    {stable.blockedByModel&&<Text testID="mwd_asset_stable_rejected" accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>
     {es?'Liquidación simulada bloqueada por déficit de reserva.':'Modeled settlement blocked by reserve shortfall.'}
    </Text>}
   </>}
   <Text testID="mwd_stable_safety_notice" style={s.notice}>{es?'Reservas reales no verificadas; emisión y redención no autorizadas.':'Real reserves not verified; issuance and redemption not authorized.'}</Text>
  </View>
  <View style={s.card}>
   <Text testID="mwd_variable_heading" accessibilityRole="header" style={s.heading}>{es?'Criptomoneda de valor variable (DEMO)':'Variable-value cryptocurrency (DEMO)'}</Text>
   <Choice group="variable" value={variableChoice} setValue={setVariableChoice} es={es}/>
   {!variable?<Blocked id="mwd_asset_variable_unavailable" es={es}/>:<>
    <Item id="mwd_asset_variable_amount" name={es?'Unidades del ejemplo':'Example units'}>{variable.exampleUnits}</Item>
    <Item id="mwd_asset_variable_max" name={es?'Máximo ficticio':'Fictional maximum'}>{variable.after.maxUnits}</Item>
    <Item id="mwd_asset_variable_issued" name={es?'Unidades emitidas del ejemplo':'Issued example units'}>{variable.after.issuedUnits}</Item>
    <Item id="mwd_asset_variable_reserved" name={es?'Unidades reservadas del ejemplo':'Example reserved units'}>{variable.before.reservedUnits} → {variable.after.reservedUnits}</Item>
    <Item id="mwd_asset_variable_available" name={es?'Unidades no asignadas del ejemplo':'Unallocated example units'}>{variable.before.unallocatedUnits} → {variable.after.unallocatedUnits}</Item>
    {variable.blockedByModel&&<Text testID="mwd_asset_variable_rejected" accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>
     {es?'Asignación ficticia bloqueada por límite de suministro.':'Fictional allocation blocked by supply ceiling.'}
    </Text>}
   </>}
   <Text testID="mwd_variable_safety_notice" style={s.notice}>{es?'Sin emisión autorizada ni precio de mercado verificado.':'No authorized issuance or verified market price.'}</Text>
  </View>
  <Text testID="mwd_assets_safety_notice" style={s.notice}>{es?'Datos ficticios; no son saldos y no afectan las remesas.':'Fictional data; not balances and do not affect remittances.'}</Text>
 </View>;
}
const s=StyleSheet.create({
 container:{gap:10,marginTop:8},card:{gap:8,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8},
 options:{gap:6},heading:{color:'#fff',fontSize:16,fontWeight:'700'},text:{color:'#fff'},
 notice:{color:'#ffdc91',fontSize:13},button:{minHeight:48,padding:10,borderWidth:1,borderColor:'#5384b4',
 backgroundColor:'#235991',borderRadius:8,justifyContent:'center'},
 selected:{borderWidth:2,borderColor:'#b0d8ff',backgroundColor:'#19426d'},
 buttonText:{color:'#fff',fontWeight:'700',textAlign:'center'}
});
