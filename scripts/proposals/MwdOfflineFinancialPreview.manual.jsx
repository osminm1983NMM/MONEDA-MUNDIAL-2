import React from 'react';
import {ScrollView,Text,View,StyleSheet} from 'react-native';
const {buildDemoView}=require('./mwd-offline-financial-demo.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
export default function MwdOfflineFinancialPreview(){
 let data;
 try{data=buildDemoView(createDemoFixture());if(data.mode!=='SYNTHETIC'||data.networkEnabled!==false||data.realMoneyEnabled!==false||data.persistenceEnabled!==false||data.settlementAuthorized!==false||data.issuanceAuthorized!==false||data.redemptionAuthorized!==false)throw Error('unsafe preview');}catch{return <View style={s.page}><Text>DEMO BLOQUEADA — revisión técnica pendiente</Text></View>;}
 return <ScrollView contentContainerStyle={s.page}>
 <Text style={s.title}>Moneda Mundial 2.0</Text><Text>{data.banner}</Text>
 <View style={s.card}><Text style={s.heading}>Remesas USD–HNL</Text><Text>Conciliación histórica simulada: {data.remittance.historicalRecordsMatched?'Coincide':'Revisar'}</Text><Text>Neto USD (centavos): {data.remittance.usdNetMinor}</Text><Text>Desembolso histórico HNL (centavos): {data.remittance.hnlHistoricalPayoutMinor}</Text></View>
 <View style={s.card}><Text style={s.heading}>Moneda Mundial Digital</Text><Text>Cobertura aritmética ficticia: {data.stable.arithmeticCovered?'Sí':'No'}</Text><Text>Redención pendiente simulada (centavos USD): {data.stable.pendingRedemptionUsdMinor}</Text></View>
 <View style={s.card}><Text style={s.heading}>Coin Wins — nombre provisional</Text><Text>Unidades emitidas ficticias: {data.variable.issuedUnits}</Text><Text>Unidades reservadas ficticias: {data.variable.reservedUnits}</Text></View>
 <Text>Sin conexión financiera. Sin operaciones reales. Reservas y proveedor no verificados.</Text>
 </ScrollView>;
}
const s=StyleSheet.create({page:{padding:24,gap:16,backgroundColor:'#fff'},title:{fontSize:26,fontWeight:'700',color:'#14243a'},heading:{fontSize:18,fontWeight:'600'},card:{padding:16,borderWidth:1,borderColor:'#cbd5e1',borderRadius:12,gap:8}});
