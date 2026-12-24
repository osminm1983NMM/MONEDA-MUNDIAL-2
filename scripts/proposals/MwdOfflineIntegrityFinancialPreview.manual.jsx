import React from 'react';
import {ScrollView,Text,View,StyleSheet} from 'react-native';
const {buildIntegrityPreview}=require('./mwd-offline-support-integrity-preview.manual.cjs');
const {buildRefundDisclosure}=require('./mwd-refund-disclosure.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
export default function MwdOfflineIntegrityFinancialPreview(){
 let data,support,disclosure;
 try{
  const fixture=createDemoFixture();
  const result=buildIntegrityPreview(fixture);
  disclosure=buildRefundDisclosure(fixture);
  if(disclosure.status!==result.status||disclosure.mode!=='SYNTHETIC'||disclosure.realMoneyEnabled!==false||disclosure.settlementAuthorized!==false||disclosure.refundAuthorized!==false||disclosure.hnlRecoveryVerified!==false||disclosure.receiptIssued!==false)throw Error('unsafe disclosure');
  if(result.mode!=='SYNTHETIC'||result.realMoneyEnabled!==false||result.settlementAuthorized!==false)throw Error('unsafe result');
  if(result.status==='REVIEW_REQUIRED'&&result.preview===null)
   return <View style={s.page}><Text style={s.title}>Moneda Mundial 2.0</Text><Text>DEMO — SIN DINERO REAL</Text><Text>Revisión financiera pendiente</Text><Text>No se muestran importes ni confirmaciones.</Text></View>;
  if(result.status!=='FIXTURE_MATCH'||result.eventIntegrityMatched!==true||result.historicalRecordsMatched!==true)throw Error('unsafe integrity');
  data=result.preview.summary;support=result.preview.support;
  if(!disclosure.amounts||disclosure.orderState!==support.state)throw Error('inconsistent disclosure');
  if(data.mode!=='SYNTHETIC'||data.networkEnabled!==false||data.persistenceEnabled!==false||data.realMoneyEnabled!==false||data.settlementAuthorized!==false||data.issuanceAuthorized!==false||data.redemptionAuthorized!==false||support.realMoneyEnabled!==false||support.receiptIssued!==false)throw Error('unsafe preview');
 }catch{return <View style={s.page}><Text>DEMO BLOQUEADA — revisión técnica pendiente</Text></View>;}
 return <ScrollView contentContainerStyle={s.page}>
 <Text style={s.title}>Moneda Mundial 2.0</Text><Text>{data.banner}</Text>
 <View style={s.card}><Text style={s.heading}>Remesas USD–HNL</Text><Text>Conciliación histórica simulada: {data.remittance.historicalRecordsMatched?'Coincide':'Revisar'}</Text><Text>{disclosure.amounts.usdNetLabel}: {disclosure.amounts.usdNet}</Text><Text>{disclosure.amounts.hnlPayoutLabel}: {disclosure.amounts.hnlPayout}</Text><Text>{disclosure.recoveryNotice}</Text></View>
 <View style={s.card}><Text style={s.heading}>Seguimiento de remesa ficticia</Text><Text>{support.notice}</Text><Text>Estado: {support.state}</Text><Text>Revisión: {support.evidence}</Text><Text>Principal USD (centavos): {support.principalMinor}</Text><Text>Comisión USD (centavos): {support.feeMinor}</Text><Text>Total USD (centavos): {support.totalMinor}</Text><Text>Destino HNL (centavos): {support.destinationMinor}</Text><Text>Incidencias de orden: {support.issueCount}</Text></View>
 <View style={s.card}><Text style={s.heading}>Moneda Mundial Digital</Text><Text>Cobertura aritmética ficticia: {data.stable.arithmeticCovered?'Sí':'No'}</Text><Text>Redención pendiente simulada (centavos USD): {data.stable.pendingRedemptionUsdMinor}</Text></View>
 <View style={s.card}><Text style={s.heading}>Coin Wins — nombre provisional</Text><Text>Unidades emitidas ficticias: {data.variable.issuedUnits}</Text><Text>Unidades reservadas ficticias: {data.variable.reservedUnits}</Text></View>
 <Text>Sin conexión financiera. Sin operaciones reales. Reservas y proveedor no verificados.</Text>
 </ScrollView>;
}
const s=StyleSheet.create({page:{padding:24,gap:16,backgroundColor:'#fff'},title:{fontSize:26,fontWeight:'700',color:'#14243a'},heading:{fontSize:18,fontWeight:'600'},card:{padding:16,borderWidth:1,borderColor:'#cbd5e1',borderRadius:12,gap:8}});
