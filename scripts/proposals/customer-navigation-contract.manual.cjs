'use strict';
// Draft only. No runtime import, network, tokens, account linkage, monetary
// operations or authorization decisions. UI navigation is not access control.
// A future trusted session adapter supplies these display states only after
// server-side identity verification. A caller must never derive them from
// email equality, a decoded JWT, local storage or a client-selected role.
const SERVICE_IDS=Object.freeze(['wallet','history','remittances','digital_coin']);
const STATES=new Set(['read_only','unavailable','not_enrolled']);
const SESSION_STATES=new Set(['signed_out','verifying','verified','locked']);
const LABELS=Object.freeze({
 wallet:['Billetera','Wallet'],
 history:['Historial','History'],
 remittances:['Remesas','Remittances'],
 digital_coin:['Digital y Coin','Digital and Coin']
});
function plainData(value,keys){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const p=Object.getPrototypeOf(value);if(p!==Object.prototype&&p!==null)return false;
 const own=Reflect.ownKeys(value);if(own.length!==keys.length||own.some(k=>typeof k!=='string'||!keys.includes(k)))return false;
 return keys.every(k=>{const d=Object.getOwnPropertyDescriptor(value,k);return !!d&&Object.hasOwn(d,'value')&&d.enumerable;});
}
function closed(locale='es',state='locked'){
 return Object.freeze({environment:'sandbox',sessionState:state,locale,
 realPaymentsEnabled:false,services:Object.freeze([])});
}
function projectCustomerNavigation(input){
 if(!plainData(input,['environment','locale','sessionState','services']))return closed();
 const locale=input.locale==='en'?'en':'es';
 if(input.environment!=='sandbox'||!['es','en'].includes(input.locale)||!SESSION_STATES.has(input.sessionState))return closed(locale);
 if(input.sessionState!=='verified')return closed(locale,input.sessionState);
 if(!plainData(input.services,SERVICE_IDS)||!SERVICE_IDS.every(id=>STATES.has(input.services[id])))return closed(locale);
 // Only navigation to read-only views is modeled. All write actions remain disabled,
 // even for a verified account. No DEMO balance is carried into the financial LAB.
 const services=SERVICE_IDS.map(id=>Object.freeze({
 id,label:LABELS[id][locale==='en'?1:0],
 state:input.services[id],canOpenReadOnlyView:input.services[id]==='read_only',
 canMoveFunds:false
 }));
 return Object.freeze({environment:'sandbox',sessionState:'verified',locale,
 realPaymentsEnabled:false,services:Object.freeze(services)});
}
module.exports=Object.freeze({projectCustomerNavigation,SERVICE_IDS});
