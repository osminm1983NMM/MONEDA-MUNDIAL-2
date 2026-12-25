'use strict';
// Offline DEMO presentation adapter. No network, persistence or financial execution.
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const labels=Object.freeze({
 QUOTED:['Cotización preparada','Quote prepared'],
 CONFIRMED:['Orden confirmada (DEMO)','Order confirmed (DEMO)'],
 CANCELLED:['Orden cancelada','Order cancelled'],
 EXPIRED:['Cotización vencida','Quote expired'],
 SIMULATED_PAID:['Entrega simulada','Simulated delivery'],
 SIMULATED_REFUNDED:['Reembolso simulado','Simulated refund']
});
function buildRemittanceTracking(input, locale='es'){
 if(locale!=='es'&&locale!=='en')throw new TypeError('unsupported locale');
 const order=simulateOrderHistory(input);
 const lang=locale==='es'?0:1;
 return Object.freeze({
  mode:'SYNTHETIC',
  banner:lang===0?'DEMOSTRACIÓN: sin dinero real':'DEMO: no real money',
  orderId:order.orderId,
  status:order.state,
  statusLabel:labels[order.state][lang],
  sourceCurrency:'USD',
  destinationCurrency:'HNL',
  principalMinor:order.principalMinor,
  feeMinor:order.feeMinor,
  totalMinor:order.totalMinor,
  destinationMinor:order.destinationMinor,
  lastEventAtMs:order.lastEventAtMs,
  uniqueEvents:order.uniqueEvents,
  terminal:['CANCELLED','EXPIRED','SIMULATED_REFUNDED'].includes(order.state),
  settlementAuthorized:false,
  refundAuthorized:false,
  providerVerified:false
 });
}
module.exports=Object.freeze({buildRemittanceTracking});
