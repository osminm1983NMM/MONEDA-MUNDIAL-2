'use strict';
// Separate draft presentation adapter. Never an executable payment quote.
const {buildCombinedQuoteView}=require('./mwd-integrated-quote-view.manual.cjs');
const blocked=()=>Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',
  realMoneyEnabled:false,networkEnabled:false,persistenceEnabled:false,
  historical:null,digital:null,scenario:null});
function minor(value,currency){
  if(typeof value!=='string'||!new RegExp('^'+currency+' (0|[1-9][0-9]{0,6})\\.[0-9]{2}$').test(value))
    throw Error('invalid display amount');
  return BigInt(value.slice(4).replace('.',''));
}
function buildTransparentQuoteView(input){
  try{
    const v=buildCombinedQuoteView(input);
    if(v.mode!=='SYNTHETIC'||v.status!=='READY_FOR_DEMO'||v.realMoneyEnabled!==false||
      v.networkEnabled!==false||v.persistenceEnabled!==false||
      !v.historical||!v.digital||!v.scenario||v.historical.classification!=='HISTORICAL_FIXTURE'||
      v.scenario.classification!=='HYPOTHETICAL_QUOTE')return blocked();
    const q=v.scenario;
    if(q.mode!=='SYNTHETIC'||q.realMoneyEnabled!==false||q.networkEnabled!==false||
      q.persistenceEnabled!==false)return blocked();
    if(q.status==='INVALID_INPUT'&&q.amounts===null)
      return Object.freeze({...v,scenario:Object.freeze({...q,rateLabel:null})});
    if(q.status!=='SCENARIO_ONLY'||!q.amounts)return blocked();
    const p=minor(q.amounts.principal,'USD'),f=minor(q.amounts.fee,'USD'),
      t=minor(q.amounts.total,'USD'),d=minor(q.amounts.destination,'HNL');
    // Verify the exact existing fixture contract, not an externally fetched FX rate.
    if(p<100n||p>100000n||f!==200n||t!==p+f||d!==25n*p)return blocked();
    return Object.freeze({...v,scenario:Object.freeze({...q,
      rateLabel:'Tasa ficticia: 1 USD = '+String(d/p)+' HNL',
      rateVerified:false,rateSource:'SYNTHETIC_FIXTURE'})});
  }catch{return blocked();}
}
module.exports=Object.freeze({buildTransparentQuoteView});
