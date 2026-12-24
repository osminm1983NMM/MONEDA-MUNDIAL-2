'use strict';
// Draft integration, not imported by the compiled Android DEMO.
// Synthetic fixture only. No transfer actions, provider connection or persistence.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {buildSupportDemoView}=require('./mwd-offline-support-demo.manual.cjs');
const {reviewBatchIntegrity}=require('./mwd-remittance-batch-integrity.manual.cjs');
function buildIntegrityPreview(input){
  const fixture=snapshotFixture(input);
  const audit=reviewBatchIntegrity(fixture.remittance);
  const preview=buildSupportDemoView(fixture);
  for(const key of ['settlementAuthorized','refundAuthorized','providerVerified','realMoneyEnabled']){
    if(audit[key]!==false)throw new Error('unsafe integrity result');
  }
  if(audit.mode!=='SYNTHETIC'||preview.summary.mode!=='SYNTHETIC')
    throw new Error('synthetic preview required');
  if(audit.orderCount!==1)throw new Error('single support preview only');
  if(!audit.batchAuditMatched){
    // Do not render a positive support claim when either audit gate fails.
    return Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',
      notice:'DEMO — REVISIÓN FINANCIERA PENDIENTE',
      eventIntegrityMatched:audit.eventIntegrityMatched,
      historicalRecordsMatched:audit.historicalRecordsMatched,
      preview:null,realMoneyEnabled:false,settlementAuthorized:false});
  }
  return Object.freeze({mode:'SYNTHETIC',status:'FIXTURE_MATCH',
    notice:'DEMO — COINCIDENCIA DE DATOS FICTICIOS',
    eventIntegrityMatched:audit.eventIntegrityMatched,
    historicalRecordsMatched:audit.historicalRecordsMatched,
    preview,realMoneyEnabled:false,settlementAuthorized:false});
}
module.exports=Object.freeze({buildIntegrityPreview});
