'use strict';
// Pure display gate for the isolated candidate. No payments, storage or network.
const {buildFxPreview}=require('./mwd-fx-preview-projection.manual.cjs');
const {buildDigitalPreview}=require('./mwd-digital-preview-projection.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
function blocked(){return Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',realMoneyEnabled:false,fx:null,digital:null});}
function exact(o,keys){return o&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));}
function reviewIntegratedDisplay(fxInput,digitalInput){
  try{
    const fx=snapshotFixture(fxInput),d=snapshotFixture(digitalInput);
    if(!exact(fx,['mode','status','realMoneyEnabled','amounts','notice','recoveryNotice'])||
       !exact(d,['mode','status','realMoneyEnabled','values','notice'])||
       fx.mode!=='SYNTHETIC'||d.mode!=='SYNTHETIC'||fx.status!=='FIXTURE_MATCH'||d.status!=='SCENARIO_ONLY'||
       fx.realMoneyEnabled!==false||d.realMoneyEnabled!==false||
       !exact(fx.amounts,['usd','hnl'])||!exact(d.values,['arithmeticCovered','pendingUsdMinor','reservedUnits']))return blocked();
    if(typeof fx.amounts.usd!=='string'||!/^USD (0|[1-9][0-9]{0,27})\.[0-9]{2}$/.test(fx.amounts.usd)||
       typeof fx.amounts.hnl!=='string'||!/^HNL (0|[1-9][0-9]{0,27})\.[0-9]{2}$/.test(fx.amounts.hnl)||
       typeof d.values.arithmeticCovered!=='boolean'||
       ![d.values.pendingUsdMinor,d.values.reservedUnits].every(v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,29})$/.test(v)))return blocked();
    // Never copy potentially misleading notice text from input.
    return Object.freeze({mode:'SYNTHETIC',status:'READY_FOR_DEMO',realMoneyEnabled:false,
      fx:Object.freeze({amounts:Object.freeze({...fx.amounts}),
        notice:'DEMO — cotización ficticia; no es oferta ni comprobante de pago.',
        recoveryNotice:'Desembolso histórico HNL bruto; recuperación no verificada.'}),
      digital:Object.freeze({values:Object.freeze({...d.values}),
        notice:'DEMO — reservas, precio de mercado y emisión no verificados. Sin conversión ni fondos reales.'})});
  }catch{return blocked();}
}
function buildIntegratedDisplay(){
  try{return reviewIntegratedDisplay(buildFxPreview(),buildDigitalPreview());}catch{return blocked();}
}
module.exports=Object.freeze({buildIntegratedDisplay,reviewIntegratedDisplay});
