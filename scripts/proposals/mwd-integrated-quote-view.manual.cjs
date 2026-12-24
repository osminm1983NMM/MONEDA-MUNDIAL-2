'use strict';
// Draft combined view model: synthetic-only, no account, payment or persistence.
// The historic reconciliation and hypothetical quotation must never be added together.
const {buildIntegratedDisplay,reviewIntegratedDisplay}=require('./mwd-integrated-display-gate.manual.cjs');
const {previewSyntheticQuote}=require('./mwd-remittance-quote-input.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const blocked=()=>Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',realMoneyEnabled:false,
  historical:null,digital:null,scenario:null,networkEnabled:false,persistenceEnabled:false});
function assemble(display,text){
  if(display.mode!=='SYNTHETIC'||display.status!=='READY_FOR_DEMO'||display.realMoneyEnabled!==false||
     !display.fx||!display.digital)return blocked();
  const quote=previewSyntheticQuote(text);
  if(quote.mode!=='SYNTHETIC'||quote.realMoneyEnabled!==false||quote.networkEnabled!==false||
     quote.persistenceEnabled!==false)return blocked();
  if(quote.status==='REVIEW_REQUIRED')return blocked();
  return Object.freeze({mode:'SYNTHETIC',status:'READY_FOR_DEMO',realMoneyEnabled:false,
    historical:Object.freeze({classification:'HISTORICAL_FIXTURE',...display.fx}),
    digital:display.digital,
    scenario:Object.freeze({classification:'HYPOTHETICAL_QUOTE',...quote}),
    networkEnabled:false,persistenceEnabled:false});
}
function buildCombinedQuoteView(text){
  try{return assemble(buildIntegratedDisplay(),text);}catch{return blocked();}
}
function reviewCombinedQuoteView(fx,digital,text){
  try{return assemble(reviewIntegratedDisplay(snapshotFixture(fx),snapshotFixture(digital)),text);}
  catch{return blocked();}
}
module.exports=Object.freeze({buildCombinedQuoteView,reviewCombinedQuoteView});
