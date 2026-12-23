'use strict';
// Synthetic supply allocation transition; never mint, burn, list or transfer a real asset.
const {reviewVariableSupply}=require('./mwd-parallel-financial-boundaries.manual.cjs');
function reviewAllocation(input){
  const fields=['mode','before','action','units'];
  function exact(o,keys){if(!o||Object.getPrototypeOf(o)!==Object.prototype||Reflect.ownKeys(o).length!==keys.length||!keys.every(k=>Object.hasOwn(o,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value')))throw new TypeError('invalid record');}
  exact(input,fields);exact(input.before,['mode','maxUnits','issuedUnits','reservedUnits']);
  if(input.mode!=='SYNTHETIC'||typeof input.units!=='string'||!/^[1-9][0-9]{0,29}$/.test(input.units))throw new Error('synthetic units required');
  reviewVariableSupply(input.before);
  const max=BigInt(input.before.maxUnits),issued=BigInt(input.before.issuedUnits),amount=BigInt(input.units);
  let reserved=BigInt(input.before.reservedUnits);
  if(input.action==='RESERVE'){if(amount>max-issued-reserved)throw new Error('allocation ceiling');reserved+=amount;}
  else if(input.action==='RELEASE'){if(amount>reserved)throw new Error('release exceeds reservation');reserved-=amount;}
  else throw new Error('unsupported action');
  const after=Object.freeze({mode:'SYNTHETIC',maxUnits:String(max),issuedUnits:String(issued),reservedUnits:String(reserved)});
  const result=reviewVariableSupply(after);
  return Object.freeze({mode:'SYNTHETIC',after,unallocatedUnits:result.unallocatedUnits,issuanceAuthorized:false,transferAuthorized:false,marketPriceVerified:false});
}
module.exports=Object.freeze({reviewAllocation});
