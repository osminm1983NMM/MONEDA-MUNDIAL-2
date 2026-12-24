'use strict';
// Unintegrated proposal for the offline DEMO. No IO, network, payment or persistence.
// Historical HNL payout is not proof of recovery after a simulated USD refund.
const {buildIntegrityPreview}=require('./mwd-offline-support-integrity-preview.manual.cjs');
function minorText(value,currency,allowNegative=false){
  const pattern=allowNegative?/^(?:0|-?[1-9][0-9]{0,29})$/:/^(?:0|[1-9][0-9]{0,29})$/;
  if(typeof value!=='string'||!pattern.test(value))throw new TypeError('canonical minor units required');
  const negative=value.startsWith('-'),digits=(negative?value.slice(1):value).padStart(3,'0');
  return currency+' '+(negative?'-':'')+digits.slice(0,-2)+'.'+digits.slice(-2);
}
function buildRefundDisclosure(input){
  const result=buildIntegrityPreview(input);
  if(result.mode!=='SYNTHETIC'||result.realMoneyEnabled!==false||result.settlementAuthorized!==false)
    throw new Error('unsafe disclosure');
  const base={mode:'SYNTHETIC',realMoneyEnabled:false,settlementAuthorized:false,
    refundAuthorized:false,hnlRecoveryVerified:false,receiptIssued:false,
    notice:'DEMO — NO ES COMPROBANTE DE PAGO'};
  if(result.status==='REVIEW_REQUIRED'&&result.preview===null)
    return Object.freeze({...base,status:'REVIEW_REQUIRED',amounts:null,
      recoveryNotice:'Revisión financiera pendiente. No se muestran importes.'});
  if(result.status!=='FIXTURE_MATCH'||result.eventIntegrityMatched!==true||
     result.historicalRecordsMatched!==true||!result.preview)
    throw new Error('integrity gate required');
  const {summary,support}=result.preview;
  if(summary.mode!=='SYNTHETIC'||summary.realMoneyEnabled!==false||
     summary.settlementAuthorized!==false||summary.networkEnabled!==false||
     summary.persistenceEnabled!==false||support.realMoneyEnabled!==false||
     support.receiptIssued!==false)
    throw new Error('unsafe presentation');
  const refunded=support.state==='Reembolso simulado';
  return Object.freeze({...base,status:'FIXTURE_MATCH',
    orderState:support.state,
    amounts:Object.freeze({
      usdNetLabel:'Neto USD histórico ficticio (cobros menos reembolsos)',
      usdNet:minorText(summary.remittance.usdNetMinor,'USD',true),
      hnlPayoutLabel:'Desembolso HNL histórico ficticio (bruto, recuperación no verificada)',
      hnlPayout:minorText(summary.remittance.hnlHistoricalPayoutMinor,'HNL')
    }),
    recoveryNotice:refunded
      ?'Reembolso USD simulado. La recuperación del desembolso HNL no está verificada; no implica liquidación final.'
      :'El desembolso histórico ficticio no acredita recuperación, liquidación ni fondos reales.'
  });
}
module.exports=Object.freeze({buildRefundDisclosure});
