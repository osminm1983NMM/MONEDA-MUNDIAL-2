import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
const {buildDigitalAssetsScenario}=require('./scripts/proposals/mwd-digital-assets-view.manual.cjs');
const {createDemoFixture}=require('./scripts/proposals/mwd-offline-financial-fixture.manual.cjs');

// Separate, read-only arithmetic previews. No account data, network, real reserves,
// price feed, wallet balances, minting, settlement, or redemption operations.
export default function OfflineDigitalAssetsPreview({locale='es'}){
 const es=locale==='es';
 let data,scenario;
 try {
  if(!es&&locale!=='en') throw new Error('unsupported locale');
  const fixture=createDemoFixture();
  scenario=buildDigitalAssetsScenario(fixture.stable,fixture.variable);
  if(scenario.mode!=='SYNTHETIC'||scenario.stableExecuted!==false||scenario.variableExecuted!==false)throw new Error('unsafe scenario');
  data=scenario.after;
  if(data.mode!=='SYNTHETIC'||data.stable.reserveVerified!==false||
     data.stable.issuanceAuthorized!==false||data.stable.redemptionAuthorized!==false||
     data.variable.issuanceAuthorized!==false||data.variable.marketPriceVerified!==false)
    throw new Error('unsafe asset preview');
 } catch {
  return <Text testID="mwd_assets_blocked" accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.text}>{es?'Vista de monedas DEMO bloqueada':'DEMO asset preview blocked'}</Text>;
 }
 return <View style={s.container}>
  <Text testID="mwd_assets_heading" accessibilityRole="header" style={s.heading}>{es?'Monedas digitales — simulación independiente':'Digital assets — independent simulation'}</Text>
  <View style={s.card}>
   <Text testID="mwd_stable_heading" accessibilityRole="header" style={s.heading}>Moneda Mundial Digital</Text>
   <Text style={s.text}>{es?'Cobertura aritmética del ejemplo':'Example arithmetic coverage'}: {data.stable.arithmeticCovered?(es?'Suficiente en el ejemplo':'Sufficient in example'):(es?'Insuficiente en el ejemplo':'Insufficient in example')}</Text>
   <Text style={s.text}>{es?'Déficit ficticio (centavos USD)':'Fictional shortfall (USD cents)'}: {data.stable.shortfallUsdMinor}</Text>
   <Text style={s.text}>{es?'Redención pendiente del ejemplo (centavos USD)':'Example pending redemption (USD cents)'}: {scenario.stablePendingBeforeMinor} → {scenario.stablePendingAfterMinor}</Text>
   <Text testID="mwd_stable_safety_notice" style={s.notice}>{es?'Reservas reales no verificadas; emisión y redención no autorizadas.':'Real reserves not verified; issuance and redemption not authorized.'}</Text>
  </View>
  <View style={s.card}>
   <Text testID="mwd_variable_heading" accessibilityRole="header" style={s.heading}>{es?'Criptomoneda de valor variable (DEMO)':'Variable-value cryptocurrency (DEMO)'}</Text>
   <Text style={s.text}>{es?'Unidades no asignadas del ejemplo':'Unallocated example units'}: {scenario.before.variable.unallocatedUnits} → {data.variable.unallocatedUnits}</Text>
   <Text style={s.text}>{es?'Unidades reservadas del ejemplo':'Example reserved units'}: {scenario.variableReservedBeforeUnits} → {scenario.variableReservedAfterUnits}</Text>
   <Text testID="mwd_variable_safety_notice" style={s.notice}>{es?'Sin emisión autorizada ni precio de mercado verificado.':'No authorized issuance or verified market price.'}</Text>
  </View>
  <Text testID="mwd_assets_safety_notice" style={s.notice}>{es?'Datos ficticios; no son saldos y no afectan las remesas.':'Fictional data; not balances and do not affect remittances.'}</Text>
 </View>;
}
const s=StyleSheet.create({
 container:{gap:10,marginTop:8},
 card:{gap:6,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8},
 heading:{color:'#fff',fontSize:16,fontWeight:'700'},
 text:{color:'#fff'},
 notice:{color:'#ffdc91'}
});
