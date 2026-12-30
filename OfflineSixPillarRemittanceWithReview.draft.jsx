import React, {useState} from 'react';
import {View, Text, Pressable, TextInput, StyleSheet} from 'react-native';
import OfflineDigitalAssetScenarioLab from './OfflineDigitalAssetScenarioLab.draft.jsx';
import OfflineThreePillarScenarioLab from './OfflineThreePillarScenarioLab.draft.jsx';
import OfflineRemittanceReviewPreview from './OfflineRemittanceReviewPreview.draft.jsx';
const {buildRemittanceTracking}=require('./scripts/proposals/mwd-remittance-tracking-view.manual.cjs');
const {buildSyntheticScenarioAccounting}=require('./scripts/proposals/mwd-tracking-scenario-accounting.manual.cjs');
const {parseDemoAmount,formatDemoMinor,buildTrackingQuoteBundle}=require('./scripts/proposals/mwd-tracking-decimal-quote.manual.cjs');
const {saveOrderSessionReceipt,removeSessionReceipt,emptyReceiptSession,MAX_RECEIPTS}=require('./scripts/proposals/mwd-remittance-receipt-session.manual.cjs');
// Presentation-only control. Stable identifiers are independent of language and
// labels. The native disabled state and accessibility state remain synchronized.
function DemoAction({id,title,onPress,disabled=false,selected,accessibilityLabel,accessibilityHint}){
 return <Pressable
  testID={id}
  accessible={true}
  accessibilityRole="button"
  accessibilityLabel={accessibilityLabel||title}
  accessibilityHint={accessibilityHint}
  accessibilityState={typeof selected==='boolean'?{disabled,selected}:{disabled}}
  disabled={disabled}
  onPress={onPress}
  style={({pressed})=>[controls.action,selected&&controls.selected,disabled&&controls.disabled,pressed&&!disabled&&controls.pressed]}>
   <Text style={[controls.actionText,disabled&&controls.disabledText]}>{title}</Text>
 </Pressable>;
}
const controls=StyleSheet.create({
 action:{minHeight:48,paddingVertical:12,paddingHorizontal:14,borderWidth:1,borderColor:'#5384b4',borderRadius:8,backgroundColor:'#235991',justifyContent:'center',alignItems:'center'},
 selected:{borderWidth:2,borderColor:'#b0d8ff'},
 disabled:{backgroundColor:'#38485d',borderColor:'#8293a9'},
 pressed:{backgroundColor:'#19426d'},
 actionText:{color:'#fff',fontWeight:'700',textAlign:'center',fontSize:15},
 disabledText:{color:'#e2e8f0'}
});
const orderId='demo-order000000000000';
const createdAtMs=1000;
const statusLabels={QUOTED:['Cotización','Quote'],CONFIRMED:['Confirmación','Confirmation'],SIMULATED_PAID:['Entrega simulada','Simulated delivery'],SIMULATED_REFUNDED:['Reembolso simulado','Simulated refund'],CANCELLED:['Cancelación','Cancellation'],EXPIRED:['Vencimiento','Expiry']};
const scenarios={delivery:['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED'],cancel:['CANCELLED'],cancelAfterConfirm:['CONFIRMED','CANCELLED'],expiry:['EXPIRED']};
const scenarioLabels={delivery:['Entrega y reembolso','Delivery and refund'],cancel:['Cancelación antes de confirmar','Cancellation before confirmation'],cancelAfterConfirm:['Cancelación tras confirmar','Cancellation after confirmation'],expiry:['Vencimiento','Expiry']};
const baseFixture={mode:'SYNTHETIC',orderId,beneficiaryRef:'demo-beneficiary000000000',createdAtMs};
// Separate six-pillar draft composition; the prior frozen candidate is unchanged.
export default function OfflineSixPillarRemittanceWithReview(){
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
 let data,order,reviewTerms;
 try {
  const bundle=buildTrackingQuoteBundle(amount,createdAtMs);
  reviewTerms=bundle.reviewTerms;
  const fixture={...baseFixture,quote:bundle.quote};
  order={...fixture,orderId:activeOrderId,events:states.slice(0,step).map((to,i)=>({
   mode:'SYNTHETIC',eventId:'demo-event00000000000'+revision+'x'+i,orderId:activeOrderId,to,atMs:to==='EXPIRED'?fixture.quote.expiresAtMs:2000+i
  }))};
  data=buildRemittanceTracking(order,locale);
 } catch {
  return <Text testID="mwd_remit_unavailable" accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{color:'#fff'}}>{es?'Demostración no disponible':'Demo unavailable'}</Text>;
 }
 // Reconciliation is an optional read-only illustration. Failure must never be
 // presented as a match or prevent the synthetic quote from remaining visible.
 let accounting=null;
 try {
  const result=buildSyntheticScenarioAccounting(order);
  if(result.mode!=='SYNTHETIC'||result.classification!=='GENERATED_SCENARIO'||result.orderId!==data.orderId||result.status!==data.status||
     result.arithmeticMatched!==true||result.recordEvidenceVerified!==false||result.providerVerified!==false||
     result.hnlRecoveryVerified!==false||result.refundPolicyVerified!==false||
     result.settlementAuthorized!==false||result.refundAuthorized!==false||result.realMoneyEnabled!==false)
    throw new Error('unsafe scenario accounting');
  // Refuse to display malformed or negative minor-unit strings.
  for(const field of ['usdFundingMinor','usdRefundMinor','usdNetMinor','hnlGrossPayoutMinor']) formatDemoMinor(result[field]);
  accounting=result;
 } catch {
  accounting=null;
 }
 // A quote review is local to an unapplied, still-QUOTED order. A status
 // transition must invalidate an already acknowledged local review as well.
 const quoteReviewBlocked=quoteInputPending||data.status!=='QUOTED';
 const money=formatDemoMinor;
 const rateText=reviewTerms.rateDenominator==='1'?reviewTerms.rateNumerator:reviewTerms.rateNumerator+'/'+reviewTerms.rateDenominator;
 const feeText=money(reviewTerms.feeMinor).replace(/\.00$/,'');
 const receiptCounts=receipts.reduce((acc,item)=>{acc[item.status]=(acc[item.status]||0)+1;return acc;},{});
 const saveReceipt=()=>{if(quoteInputPending||data.status==='QUOTED')return;setReceiptSession(old=>saveOrderSessionReceipt(old,order,data,locale));};
 const receiptMessages={
  SAVED:['Comprobante DEMO guardado en esta sesión.','DEMO receipt saved for this session.'],
  UPDATED:['Comprobante DEMO actualizado.','DEMO receipt updated.'],
  UNCHANGED:['Este comprobante ya está guardado.','This receipt is already saved.'],
  FULL:['Límite alcanzado. Elimina un comprobante local antes de guardar otro.','Limit reached. Remove a local receipt before saving another.'],
  REJECTED:['No se guardó: datos del comprobante incompatibles o desactualizados.','Not saved: incompatible or outdated receipt data.'],
  REMOVED:['Comprobante local eliminado.','Local receipt removed.']
 };
 return <View style={{padding:16,gap:10,backgroundColor:'#152338',borderRadius:12}}>
  <Text testID="mwd_remit_banner" accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{data.banner}</Text>
  <Text style={{color:'#fff'}}>{es?'Cotización ficticia: '+rateText+' HNL por USD; comisión fija USD '+feeText:'Fictional quote: '+rateText+' HNL per USD; fixed USD '+feeText+' fee'}</Text>
  <Text style={{color:'#fff'}}>{es?'Monto personalizado (USD 1.00–1000.00; punto o coma decimal)':'Custom amount (USD 1.00–1000.00; decimal point or comma)'}</Text>
  <TextInput testID="mwd_remit_amount" accessibilityLabel={es?'Monto en dólares':'Amount in dollars'} accessibilityHint={es?'Monto ficticio de uno a mil dólares; no mueve dinero.':'Fictional amount from one to one thousand dollars; no money is moved.'} keyboardType="decimal-pad" maxLength={12} value={draft} onChangeText={setDraft} style={{backgroundColor:'#fff',color:'#111',minHeight:48,padding:10,borderRadius:6}}/>
  {!validDraft&&<Text testID="mwd_remit_amount_error" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:'#ffb4a9'}}>{es?'Introduce un monto válido':'Enter a valid amount'}</Text>}
  <DemoAction id="mwd_remit_calculate" title={es?'Calcular cotización DEMO':'Calculate DEMO quote'} disabled={!validDraft||!quoteInputPending} onPress={()=>changeAmount(draft)}/>
  {quoteInputPending&&<View style={{gap:6}}>
   <Text testID="mwd_remit_pending_amount" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:'#ffdc91'}}>{es?'Monto sin aplicar. Se muestra la última cotización; recalcula o restaura el monto antes de continuar.':'Unapplied amount. The previous quote is shown; recalculate or restore the amount before continuing.'}</Text>
   <DemoAction id="mwd_remit_restore_amount" title={es?'Restaurar monto cotizado':'Restore quoted amount'} onPress={()=>setDraft(amount)}/>
  </View>}
  {['25','50','100','200','500'].map(value=><DemoAction key={value} id={'mwd_remit_preset_'+value} title={'USD '+value+(parseDemoAmount(value)===appliedMinor?' ✓':'')} selected={parseDemoAmount(value)===appliedMinor} disabled={!quoteInputPending&&parseDemoAmount(value)===appliedMinor} onPress={()=>changeAmount(value)}/>)}
  <Text testID="mwd_remit_status" accessibilityLiveRegion="polite" style={{color:'#fff'}}>USD → HNL | {data.statusLabel}</Text>
  <Text testID="mwd_remit_principal" style={{color:'#fff'}}>{es?'Envío':'Send'}: USD {money(data.principalMinor)}</Text>
  <Text testID="mwd_remit_fee" style={{color:'#fff'}}>{es?'Comisión':'Fee'}: USD {money(data.feeMinor)}</Text>
  <Text testID="mwd_remit_total" style={{color:'#fff'}}>{es?'Total':'Total'}: USD {money(data.totalMinor)}</Text>
  <Text testID="mwd_remit_destination" style={{color:'#fff'}}>{es?'Importe HNL cotizado (ficticio)':'Quoted HNL amount (fictional)'}: HNL {money(data.destinationMinor)}</Text>
  {data.status!=='QUOTED'&&<Text testID="mwd_review_control_order_closed" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:'#ffdc91'}}>{es?'Esta orden ya avanzó. Inicia un ejemplo nuevo para revisar otra cotización.':'This order has advanced. Start a new example to review another quote.'}</Text>}
  <OfflineRemittanceReviewPreview key={activeOrderId+":"+String(quoteReviewBlocked)} locale={locale} terms={reviewTerms} tracking={data} revision={revision} quotePending={quoteReviewBlocked}/>
  <Text testID="mwd_remit_scenario" style={{color:'#fff'}}>{es?'Escenario de demostración':'Demo scenario'}: {scenarioLabels[scenario][es?0:1]}</Text>
  <DemoAction id="mwd_remit_scenario_delivery" selected={scenario==='delivery'} title={es?'Entrega y reembolso':'Delivery and refund'} disabled={quoteInputPending} onPress={()=>choose('delivery')}/>
  <DemoAction id="mwd_remit_scenario_cancel" selected={scenario==='cancel'} title={scenarioLabels.cancel[es?0:1]} disabled={quoteInputPending} onPress={()=>choose('cancel')}/>
  <DemoAction id="mwd_remit_scenario_cancel_confirmed" selected={scenario==='cancelAfterConfirm'} title={scenarioLabels.cancelAfterConfirm[es?0:1]} disabled={quoteInputPending} onPress={()=>choose('cancelAfterConfirm')}/>
  <DemoAction id="mwd_remit_scenario_expiry" selected={scenario==='expiry'} title={es?'Vencimiento':'Expiry'} disabled={quoteInputPending} onPress={()=>choose('expiry')}/>
  <DemoAction id="mwd_remit_advance" title={es?'Siguiente estado simulado':'Next simulated status'} disabled={quoteInputPending||step>=states.length} onPress={()=>{if(!quoteInputPending)setStep(s=>Math.min(s+1,states.length));}}/>
  <Text testID="mwd_remit_history" accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{es?'Historial de la remesa DEMO':'DEMO remittance history'}</Text>
  {['QUOTED',...states.slice(0,step)].map((status,index)=><Text key={status} testID={'mwd_remit_history_'+status} accessibilityState={{selected:status===data.status}} style={{color:'#fff'}}> {index+1}. {statusLabels[status][es?0:1]} {status===data.status?'•':''}</Text>)}
  <Text testID="mwd_remit_reference" style={{color:'#fff'}}>{es?'Referencia ficticia':'Fictional reference'}: {data.orderId}</Text>
  <Text testID="mwd_remit_event_count" style={{color:'#fff'}}>{es?'Eventos registrados en memoria':'Events recorded in memory'}: {data.uniqueEvents}</Text>
  <View style={{gap:6,padding:12,borderWidth:1,borderColor:'#8293a9',borderRadius:8}}>
   <Text testID="mwd_accounting_heading" accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{es?'Conciliación aritmética del ejemplo':'Example arithmetic reconciliation'}</Text>
   {accounting===null?
    <Text testID="mwd_accounting_blocked" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:'#ffdc91'}}>{es?'Vista contable DEMO bloqueada. La cotización y el estado son ficticios y no acreditan operaciones.':'DEMO accounting preview blocked. Quote and status are fictional and do not establish any transaction.'}</Text>:
    <>
     <Text testID="mwd_accounting_funding" style={{color:'#fff'}}>{es?'Cobro ficticio':'Fictional funding'}: USD {money(accounting.usdFundingMinor)}</Text>
     <Text testID="mwd_accounting_refund" style={{color:'#fff'}}>{es?'Reembolso ficticio (política del ejemplo)':'Fictional refund (example policy)'}: USD {money(accounting.usdRefundMinor)}</Text>
     <Text testID="mwd_accounting_net" style={{color:'#fff'}}>{es?'Neto USD ficticio':'Fictional USD net'}: USD {money(accounting.usdNetMinor)}</Text>
     <Text testID="mwd_accounting_gross_hnl" style={{color:'#fff'}}>{es?'Desembolso histórico bruto ficticio':'Fictional gross historical payout'}: HNL {money(accounting.hnlGrossPayoutMinor)}</Text>
     {accounting.status==='SIMULATED_REFUNDED'&&<Text testID="mwd_accounting_recovery_warning" accessibilityLiveRegion="polite" style={{color:'#ffdc91'}}>{es?'El reembolso USD del ejemplo no acredita recuperación del desembolso HNL.':'The example USD refund does not prove recovery of the HNL payout.'}</Text>}
     {accounting.status==='CONFIRMED'&&<Text testID="mwd_accounting_confirmation_warning" style={{color:'#ffdc91'}}>{es?'Confirmar no equivale a cobrar.':'Confirmation does not establish funding.'}</Text>}
     {['CANCELLED','EXPIRED'].includes(accounting.status)&&<Text testID="mwd_accounting_terminal_warning" style={{color:'#ffdc91'}}>{es?'Este escenario no modela cobro ni desembolso; no es una liquidación.':'This scenario models no funding or payout; it is not a settlement.'}</Text>}
    </>}
   <Text testID="mwd_accounting_evidence_warning" style={{color:'#ffdc91'}}>{es?'Registros generados para este ejemplo. Sin proveedor, recuperación ni operaciones reales verificadas.':'Generated example records only. No verified provider, recovery, or real operations.'}</Text>
  </View>
  <DemoAction id="mwd_remit_receipt_save" title={es?'Guardar comprobante DEMO en memoria':'Save DEMO receipt in memory'} disabled={quoteInputPending||data.status==='QUOTED'} onPress={saveReceipt}/>
  <Text testID="mwd_remit_receipts" accessibilityRole="header" style={{color:'#fff',fontWeight:'bold'}}>{es?'Comprobantes de esta sesión':'Receipts in this session'}</Text>
  <Text testID="mwd_remit_receipt_count" accessibilityLiveRegion="polite" style={{color:'#fff'}}>{es?'Comprobantes guardados':'Saved receipts'}: {receipts.length}/{MAX_RECEIPTS}</Text>
  {receiptMessages[receiptSession.outcome]&&<Text testID="mwd_remit_receipt_message" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:'#ffdc91'}}>{receiptMessages[receiptSession.outcome][es?0:1]}</Text>}
  <View style={{gap:4}}>{['ALL','CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED','CANCELLED','EXPIRED'].map(status=><DemoAction key={status} id={'mwd_remit_filter_'+status} selected={receiptFilter===status} title={status==='ALL'?(es?'Todos':'All'):statusLabels[status][es?0:1]+' ('+(receiptCounts[status]||0)+')'} disabled={receiptFilter===status} onPress={()=>setReceiptFilter(status)}/>)}</View>
  {!receipts.some(item=>receiptFilter==='ALL'||item.status===receiptFilter)&&<Text testID="mwd_remit_receipts_empty" style={{color:'#fff'}}>{es?'No hay comprobantes para este filtro':'No receipts match this filter'}</Text>}
  {receipts.filter(item=>receiptFilter==='ALL'||item.status===receiptFilter).map(item=><View key={item.orderId} testID={'mwd_remit_receipt_'+item.orderId} style={{padding:8,borderWidth:1,borderColor:'#8293a9'}}><Text style={{color:'#fff'}}>{item.orderId}</Text><Text style={{color:'#fff'}}>{statusLabels[item.status][es?0:1]} | {es?'Total cotizado':'Quoted total'} USD {money(item.totalMinor)} | {es?'Importe cotizado':'Quoted amount'} HNL {money(item.destinationMinor)}</Text><Text style={{color:'#fff'}}>{es?'Eventos ficticios vinculados':'Linked fictional events'}: {item.uniqueEvents}</Text><Text style={{color:'#fff'}}>{es?'Solo cotización y estado de ejemplo; sin validez financiera ni prueba de cobro, desembolso o reembolso.':'Example quote and status only; no financial validity or proof of funding, payout, or refund.'}</Text><DemoAction id={'mwd_remit_remove_'+item.orderId} accessibilityLabel={(es?'Eliminar comprobante local ':'Remove local receipt ')+item.orderId} title={es?'Eliminar comprobante local':'Remove local receipt'} onPress={()=>setReceiptSession(old=>removeSessionReceipt(old,item.orderId))}/></View>)}
  <DemoAction id="mwd_remit_receipt_clear" title={es?'Borrar comprobantes de sesión':'Clear session receipts'} disabled={!receipts.length} onPress={()=>setReceiptSession(emptyReceiptSession())}/>
  <DemoAction id="mwd_remit_reset" title={es?'Reiniciar demostración':'Reset demo'} onPress={()=>{setDraft(amount);reset();}}/>
  <OfflineDigitalAssetScenarioLab locale={locale}/>
  <OfflineThreePillarScenarioLab locale={locale}/>
  <DemoAction id="mwd_remit_language" title={es?'English':'Español'} onPress={()=>setLocale(es?'en':'es')}/>
 </View>;
}
