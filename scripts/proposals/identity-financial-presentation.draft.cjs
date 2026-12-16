'use strict';
// Pure presentation of synthetic LAB read results. Not a mounted screen,
// transport, authenticator, ledger, quote engine or real-money interface.
// A trusted host must independently suppress obsolete session/read results.
// No broad portfolio, internal ownership IDs, credentials or grants exposed.
const {validSyntheticWalletBalance} = require('./identity-wallet-balance.draft.cjs');
const {validSyntheticCoinBalance,validSyntheticConversionReceipt} = require('./identity-coin-conversion-read.draft.cjs');
const {validOrderStatus} = require('../../financial-sandbox/order-status-contract.cjs');
const {presentStatus} = require('../../financial-sandbox/order-status-presentation.cjs');
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const labels = Object.freeze({
  es:Object.freeze({warning:'PRUEBA — SIN DINERO REAL',minor:'unidades mínimas de prueba',
    digital:'Moneda Mundial Digital',coin:'Moneda Mundial Coin',remittance:'Remesa de prueba',
    receipt:'Recibo de conversión de prueba',available:'Disponible',reserved:'Reservado',
    total:'Total',digital_to_coin:'Digital a Coin',coin_to_digital:'Coin a Digital',
    confirmed:'Confirmada en prueba',cancelled:'Cancelada',blocked:'Consulta no autorizada',
    unavailable:'Consulta no disponible'}),
  en:Object.freeze({warning:'TEST ONLY — NO REAL MONEY',minor:'test minor units',
    digital:'Moneda Mundial Digital',coin:'Moneda Mundial Coin',remittance:'Test remittance',
    receipt:'Test conversion receipt',available:'Available',reserved:'Reserved',
    total:'Total',digital_to_coin:'Digital to Coin',coin_to_digital:'Coin to Digital',
    confirmed:'Confirmed in test',cancelled:'Cancelled',blocked:'Read not authorized',
    unavailable:'Read unavailable'})
});
function freeze(v) {
  if (v !== null && typeof v === 'object') {
    for (const item of Object.values(v)) freeze(item);
    Object.freeze(v);
  }
  return v;
}
function presentFinancialRead(request,result,locale='es') {
  const t = locale === 'en' ? labels.en : labels.es;
  const base = {mode:'synthetic',warning:t.warning,moneyActionsEnabled:false};
  const fail = state => freeze({...base,state,message:state==='blocked'?t.blocked:t.unavailable});
  try {
    if (!['es','en'].includes(locale)) return fail('unavailable');
    let kind,id;
    if (exact(request,['action']) && request.action==='READ_BALANCE') kind='wallet';
    else if (exact(request,['action']) && request.action==='READ_COIN_BALANCE') kind='digital_coin';
    else if (exact(request,['action','orderId']) && request.action==='READ_OWN_ORDER' &&
      uuid(request.orderId)) {kind='remittance';id=request.orderId;}
    else if (exact(request,['action','quoteId']) && request.action==='READ_OWN_CONVERSION' &&
      uuid(request.quoteId)) {kind='conversion';id=request.quoteId;}
    else return fail('blocked');
    if (exact(result,['ok','code']) && result.ok===false)
      return fail(result.code==='DENIED'?'blocked':'unavailable');
    if (!exact(result,['ok','mode','kind','value']) || result.ok!==true ||
        result.mode!=='synthetic' || result.kind!==kind) return fail('unavailable');
    const v=result.value;
    let title,lines;
    const line=(label,value)=>({label,value});
    // Asset decimals are intentionally not inferred. Display exact minor units.
    const amount=n=>n+' '+t.minor;
    if (kind==='wallet' || kind==='digital_coin') {
      const digital=kind==='wallet';
      if (!(digital?validSyntheticWalletBalance(v):validSyntheticCoinBalance(v))) return fail('unavailable');
      title=digital?t.digital:t.coin;
      lines=[line(t.available,amount(v.availableMinor)),line(t.reserved,amount(v.reservedMinor)),
        line(t.total,amount(v.totalMinor))];
    } else if (kind==='remittance') {
      if (!validOrderStatus(v,id)) return fail('unavailable');
      const p=presentStatus(v,locale);
      title=t.remittance;
      lines=[line(locale==='en'?'Status':'Estado',p.statusLabel),
        line(locale==='en'?'Principal':'Principal',p.principal),
        line(locale==='en'?'Fee':'Comisión',p.fee),line(t.total,p.total),
        line(locale==='en'?'Destination':'Destino',p.destination)];
    } else {
      if (!validSyntheticConversionReceipt(v,id)) return fail('unavailable');
      title=t.receipt;
      lines=[line(locale==='en'?'Direction':'Dirección',t[v.direction]),
        line(t.digital,amount(v.digitalMinor)),line(t.coin,amount(v.coinMinor)),
        line(locale==='en'?'Status':'Estado',t[v.state])];
    }
    return freeze({...base,state:'ready',kind,title,lines});
  } catch { return fail('unavailable'); }
}
module.exports = Object.freeze({presentFinancialRead});
