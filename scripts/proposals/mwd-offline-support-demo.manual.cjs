'use strict';
// Independent read-only integration. No provider, persistence, live operation or receipt.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {buildDemoView}=require('./mwd-offline-financial-demo.manual.cjs');
const {buildSupportView}=require('./mwd-remittance-support-view.manual.cjs');
function buildSupportDemoView(input){
  const fixture=snapshotFixture(input);
  const summary=buildDemoView(fixture);
  if(fixture.remittance.orders.length!==1)throw new Error('single synthetic preview order required');
  const support=buildSupportView({mode:'SYNTHETIC',orderId:fixture.remittance.orders[0].orderId,batch:fixture.remittance});
  for(const k of ['networkEnabled','persistenceEnabled','realMoneyEnabled','settlementAuthorized','issuanceAuthorized','redemptionAuthorized'])
    if(summary[k]!==false)throw new Error('unsafe summary');
  for(const k of ['providerVerified','fxVerified','refundPolicyVerified','hnlRecoveryVerified','settlementAuthorized','refundAuthorized','receiptIssued','realMoneyEnabled'])
    if(support[k]!==false)throw new Error('unsafe support');
  if(summary.mode!=='SYNTHETIC'||support.mode!=='SYNTHETIC')throw new Error('synthetic preview required');
  const stateLabels=Object.freeze({QUOTED:'Cotizada',CONFIRMED:'Confirmada',SIMULATED_PAID:'Pago simulado',SIMULATED_REFUNDED:'Reembolso simulado',EXPIRED:'Vencida',CANCELLED:'Cancelada'});
  const evidenceLabels=Object.freeze({ORDER_REVIEW_REQUIRED:'Revisar orden',BATCH_REVIEW_REQUIRED:'Revisar lote',HISTORICAL_FIXTURE_MATCH:'Historial ficticio coincide',NO_HISTORICAL_SETTLEMENT_EXPECTED:'Sin liquidación histórica esperada'});
  if(!Object.hasOwn(stateLabels,support.orderState)||!Object.hasOwn(evidenceLabels,support.evidenceStatus))throw new Error('unknown support state');
  return Object.freeze({summary,support:Object.freeze({
    notice:support.notice,state:stateLabels[support.orderState],evidence:evidenceLabels[support.evidenceStatus],
    principalMinor:support.quote.principalMinor,feeMinor:support.quote.feeMinor,totalMinor:support.quote.totalMinor,destinationMinor:support.quote.destinationMinor,
    issueCount:support.issues.length,realMoneyEnabled:false,receiptIssued:false
  })});
}
module.exports=Object.freeze({buildSupportDemoView});
