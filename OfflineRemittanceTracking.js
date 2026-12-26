import React, {useState} from 'react';
import {View, Text, Button, TextInput} from 'react-native';
import OfflineDigitalAssetsPreview from './OfflineDigitalAssetsPreview';
const {buildRemittanceTracking}=require('./scripts/proposals/mwd-remittance-tracking-view.manual.cjs');
const {buildSyntheticScenarioAccounting}=require('./scripts/proposals/mwd-tracking-scenario-accounting.manual.cjs');
const {parseDemoAmount,formatDemoMinor,buildTrackingQuote}=require('./scripts/proposals/mwd-tracking-decimal-quote.manual.cjs');
const {saveSessionReceipt,removeSessionReceipt,emptyReceiptSession,MAX_RECEIPTS}=require('./scripts/proposals/mwd-remittance-receipt-session.manual.cjs');
const orderId='demo-order000000000000';
const createdAtMs=1000;
const statusLabels={QUOTED:['Cotización','Quote'],CONFIRMED:['Confirmación','Confirmation'],SIMULATED_PAID:['Entrega simulada','Simulated delivery'],SIMULATED_REFUNDED:['Reembolso simulado','Simulated refund'],CANCELLED:['Cancelación','Cancellation'],EXPIRED:['Vencimiento','Expiry']};
const scenarios={delivery:['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED'],cancel:['CANCELLED'],cancelAfterConfirm:['CONFIRMED','CANCELLED'],expiry:['EXPIRED']};
const scenarioLabels={delivery:['Entrega y reembolso','Delivery and refund'],cancel:['Cancelación antes de confirmar','Cancellation before confirmation'],cancelAfterConfirm:['Cancelación tras confirmar','Cancellation after confirmation'],expiry:['Vencimiento','Expiry']};
const baseFixture={mode:'SYNTHETIC',orderId,beneficiaryRef:'demo-beneficiary000000000',createdAtMs};
export default function OfflineRemittanceTracking(){
 const [step,setStep]=useState(0);
 const [amount,setAmount]=useState('100.00');
 const [draft,setDraft]=useState('100.00');
 const appliedMinor=parseDemoAmount(amount),draftMinor=parseDemoAmount(draft);
 const validDraft=draftMinor!==null;
 // Compare exact cents, not text formatting or floating-point amounts.
 const quoteInputPending=!validDraft||draftMinor!==appliedMinor;
 const [revision,setRevision]=useState(0);
 const [receiptSession,setReceiptSession]=useState(emptyReceiptSession);
 const receipts=receiptSession.records;
 const [receiptFilter,setReceiptFilter]=useState('ALL');
 const activeOrderId=orderId+String(revision);
 const reset=()=>{setStep(0);setRevision(n=>n+1);};
 const changeAmount=(value)=>{
  const minor=parseDemoAmount(value);
  if(minor===null)return;
  const normalized=formatDemoMinor(minor);
  if(minor!==appliedMinor){reset();setAmount(normalized);}
  setDraft(normalized);
 };
 const [scenario,setScenario]=useState('delivery');
 const states=scenarios[scenario];
 const choose=(value)=>{if(quoteInputPending)return;reset();setScenario(value);};
 const [locale,setLocale]=useState('es');
 const es=locale==='es';
 let data,accounting;
 try {
  const fixture={...baseFixture,quote:buildTrackingQuote(amount,createdAtMs)};
  const order={...fixture,orderId:activeOrderId,events:states.slice(0,step).map((to,i)=>({
   mode:'SYNTHETIC',eventId:'demo-event00000000000'+revision+'x'+i,orderId:activeOrderId,to,atMs:to==='EXPIRED'?fixture.quote.expiresAtMs:2000+i
  }))};
  data=buildRemittanceTracking(order,locale);
  accounting=buildSyntheticScenarioAccounting(order);
  if(accounting.orderId!==data.orderId||accounting.status!==data.status||accounting.realMoneyEnabled!==false)throw new Error('scenario mismatch');
 } catch {
  return <Text style={{color:'#fff'}}>{es?'Demostración no disponible':'Demo unavailable'}</Text>;
 }
 const money=formatDemoMinor;
 const receiptCounts=receipts.reduce((acc,item)=>{acc[item.status]=(acc[item.status]||0)+1;return acc;},{});
 const saveReceipt=()=>{if(quoteInputPending||data.status==='QUOTED')return;setReceiptSession(old=>saveSessionReceipt(old,data));};
 const receiptMessages={
  SAVED:['Comprobante DEMO guardado en esta sesión.','DEMO receipt saved for this session.'],
  UPDATED:['Comprobante DEMO actualizado.','DEMO receipt updated.'],
  UNCHANGED:['Este comprobante ya está guardado.','This receipt is already saved.'],
  FULL:['Límite alcanzado. Elimina un comprobante local antes de guardar otro.','Limit reached. Remove a local receipt before saving another.'],
  REJECTED:['No se guardó: datos del comprobante incompatibles o desactualizados.','Not saved: incompatible or outdated receipt data.'],
  REMOVED:['Comprobante local eliminado.','Local receipt removed.']
 };
 return <View style={{padding:16,gap:10,backgroundColor:'#152338',borderRadius:12}}>
  <Text style={{color:'#fff',fontWeight:'bold'}}>{data.banner}</Text>
  <Text style={{color:'#fff'}}>{es?'Cotización ficticia: 25 HNL por USD; comisión fija USD 2':'Fictional quote: 25 HNL per USD; fixed USD 2 fee'}</Text>
  <Text style={{color:'#fff'}}>{es?'Monto personalizado (USD 1.00–1000.00; punto o coma decimal)':'Custom amount (USD 1.00–1000.00; decimal point or comma)'}</Text>
  <TextInput accessibilityLabel={es?'Monto en dólares':'Amount in dollars'} keyboardType="decimal-pad" maxLength={12} value={draft} onChangeText={setDraft} style={{backgroundColor:'#fff',color:'#111',padding:10,borderRadius:6}}/>
  {!validDraft&&<Text style={{color:'#ffb4a9'}}>{es?'Introduce un monto válido':'Enter a valid amount'}</Text>}
  <Button title={es?'Calcular cotización DEMO':'Calculate DEMO quote'} disabled={!validDraft||!quoteInputPending} onPress={()=>changeAmount(draft)}/>
  {quoteInputPending&&<View style={{gap:6}}>
   <Text accessibilityRole="alert" style={{color:'#ffdc91'}}>{es?'Monto sin aplicar. Se muestra la última cotización; recalcula o restaura el monto antes de continuar.':'Unapplied amount. The previous quote is shown; recalculate or restore the amount before continuing.'}</Text>
   <Button title={es?'Restaurar monto cotizado':'Restore quoted amount'} onPress={()=>setDraft(amount)}/>
  </View>}
  {['25','50','100','200','500'].map(value=><Button key={value} title={'USD '+value+(parseDemoAmount(value)===appliedMinor?' ✓':'')} disabled={!quoteInputPending&&parseDemoAmount(value)===appliedMinor} onPress={()=>changeAmount(value)}/>)}
  <Text style={{color:'#fff'}}>USD → HNL | {data.statusLabel}</Text>
  <Text style={{color:'#fff'}}>{es?'Envío':'Send'}: USD {money(data.principalMinor)}</Text>
  <Text style={{color:'#fff'}}>{es?'Comisión':'Fee'}: USD {money(data.feeMinor)}</Text>
  <Text style={{color:'#fff'}}>{es?'Total':'Total'}: USD {money(data.totalMinor)}</Text>
  <Text style={{color:'#fff'}}>{es?'Importe HNL cotizado (ficticio)':'Quoted HNL amount (fictional)'}: HNL {money(data.destinationMinor)}</Text>
  <Text style={{color:'#fff'}}>{es?'Escenario de demostración':'Demo scenario'}: {scenarioLabels[scenario][es?0:1]}</Text>
  <Button title={es?'Entrega y reembolso':'Delivery and refund'} disabled={quoteInputPending} onPress={()=>choose('delivery')}/>
  <Button title={scenarioLabels.cancel[es?0:1]} disabled={quoteInputPending} onPress={()=>choose('cancel')}/>
  <Button title={scenarioLabels.cancelAfterConfirm[es?0:1]} disabled={quoteInputPending} onPress={()=>choose('cancelAfterConfirm')}/>
  <Button title={es?'Vencimiento':'Expiry'} disabled={quoteInputPending} onPress={()=>choose('expiry')}/>
  <Button title={es?'Siguiente estado simulado':'Next simulated status'} disabled={quoteInputPending||step>=states.length} onPress={()=>{if(!quoteInputPending)setStep(s=>Math.min(s+1,states.length));}}/>
  <Text accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{es?'Historial de la remesa DEMO':'DEMO remittance history'}</Text>
  {['QUOTED',...states.slice(0,step)].map((status,index)=><Text key={status} style={{color:'#fff'}}> {index+1}. {statusLabels[status][es?0:1]} {status===data.status?'•':''}</Text>)}
  <Text style={{color:'#fff'}}>{es?'Referencia ficticia':'Fictional reference'}: {data.orderId}</Text>
  <Text style={{color:'#fff'}}>{es?'Eventos registrados en memoria':'Events recorded in memory'}: {data.uniqueEvents}</Text>
  <View style={{gap:6,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8}}>
   <Text accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{es?'Conciliación aritmética del ejemplo':'Example arithmetic reconciliation'}</Text>
   <Text style={{color:'#fff'}}>{es?'Cobro ficticio':'Fictional funding'}: USD {money(accounting.usdFundingMinor)}</Text>
   <Text style={{color:'#fff'}}>{es?'Reembolso ficticio (política del ejemplo)':'Fictional refund (example policy)'}: USD {money(accounting.usdRefundMinor)}</Text>
   <Text style={{color:'#fff'}}>{es?'Neto USD ficticio':'Fictional USD net'}: USD {money(accounting.usdNetMinor)}</Text>
   <Text style={{color:'#fff'}}>{es?'Desembolso histórico bruto ficticio':'Fictional gross historical payout'}: HNL {money(accounting.hnlGrossPayoutMinor)}</Text>
   {accounting.status==='SIMULATED_REFUNDED'&&<Text style={{color:'#ffdc91'}}>{es?'El reembolso USD del ejemplo no acredita recuperación del desembolso HNL.':'The example USD refund does not prove recovery of the HNL payout.'}</Text>}
   {accounting.status==='CONFIRMED'&&<Text style={{color:'#ffdc91'}}>{es?'Confirmar no equivale a cobrar.':'Confirmation does not establish funding.'}</Text>}
   {['CANCELLED','EXPIRED'].includes(accounting.status)&&<Text style={{color:'#ffdc91'}}>{es?'Este escenario no modela cobro ni desembolso; no es una liquidación.':'This scenario models no funding or payout; it is not a settlement.'}</Text>}
   <Text style={{color:'#ffdc91'}}>{es?'Registros generados para este ejemplo. Sin proveedor, recuperación ni operaciones reales verificadas.':'Generated example records only. No verified provider, recovery, or real operations.'}</Text>
  </View>
  <Button title={es?'Guardar comprobante DEMO en memoria':'Save DEMO receipt in memory'} disabled={quoteInputPending||data.status==='QUOTED'} onPress={saveReceipt}/>
  <Text accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{es?'Comprobantes de esta sesión':'Receipts in this session'}</Text>
  <Text style={{color:'#fff'}}>{es?'Comprobantes guardados':'Saved receipts'}: {receipts.length}/{MAX_RECEIPTS}</Text>
  {receiptMessages[receiptSession.outcome]&&<Text accessibilityRole="alert" style={{color:'#ffdc91'}}>{receiptMessages[receiptSession.outcome][es?0:1]}</Text>}
  <View style={{gap:4}}>{['ALL','CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED','CANCELLED','EXPIRED'].map(status=><Button key={status} title={status==='ALL'?(es?'Todos':'All'):statusLabels[status][es?0:1]+' ('+(receiptCounts[status]||0)+')'} disabled={receiptFilter===status} onPress={()=>setReceiptFilter(status)}/>)}</View>
  {!receipts.some(item=>receiptFilter==='ALL'||item.status===receiptFilter)&&<Text style={{color:'#fff'}}>{es?'No hay comprobantes para este filtro':'No receipts match this filter'}</Text>}
  {receipts.filter(item=>receiptFilter==='ALL'||item.status===receiptFilter).map(item=><View key={item.orderId} style={{padding:8,borderWidth:1,borderColor:'#8293a9'}}><Text style={{color:'#fff'}}>{item.orderId}</Text><Text style={{color:'#fff'}}>{statusLabels[item.status][es?0:1]} | {es?'Total cotizado':'Quoted total'} USD {money(item.totalMinor)} | {es?'Importe cotizado':'Quoted amount'} HNL {money(item.destinationMinor)}</Text><Text style={{color:'#fff'}}>{es?'Solo cotización y estado de ejemplo; no acredita cobro, desembolso ni reembolso.':'Example quote and status only; no proof of funding, payout, or refund.'}</Text><Button title={es?'Eliminar comprobante local':'Remove local receipt'} onPress={()=>setReceiptSession(old=>removeSessionReceipt(old,item.orderId))}/></View>)}
  <Button title={es?'Borrar comprobantes de sesión':'Clear session receipts'} disabled={!receipts.length} onPress={()=>setReceiptSession(emptyReceiptSession())}/>
  <Button title={es?'Reiniciar demostración':'Reset demo'} onPress={()=>{setDraft(amount);reset();}}/>
  <OfflineDigitalAssetsPreview locale={locale}/>
  <Button title={es?'English':'Español'} onPress={()=>setLocale(es?'en':'es')}/>
 </View>;
}
