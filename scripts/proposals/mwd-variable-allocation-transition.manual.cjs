'use strict';
// Synthetic supply allocation transition; never mint, burn, list or transfer a real asset.
const {reviewVariableSupply,snapshotSyntheticRecord,isCanonicalUnsigned}=require('./mwd-parallel-financial-boundaries.manual.cjs');
function reviewAllocation(input){
  input=snapshotSyntheticRecord(input,['mode','before','action','units'],'invalid record');
  const before=snapshotSyntheticRecord(input.before,['mode','maxUnits','issuedUnits','reservedUnits'],'invalid record');
  if(input.mode!=='SYNTHETIC'||!isCanonicalUnsigned(input.units,30,false))throw new Error('synthetic units required');
  reviewVariableSupply(before);
  const max=BigInt(before.maxUnits),issued=BigInt(before.issuedUnits),amount=BigInt(input.units);
  let reserved=BigInt(before.reservedUnits);
  if(input.action==='RESERVE'){if(amount>max-issued-reserved)throw new Error('allocation ceiling');reserved+=amount;}
  else if(input.action==='RELEASE'){if(amount>reserved)throw new Error('release exceeds reservation');reserved-=amount;}
  else throw new Error('unsupported action');
  const after=Object.freeze({mode:'SYNTHETIC',maxUnits:String(max),issuedUnits:String(issued),reservedUnits:String(reserved)});
  const result=reviewVariableSupply(after);
  return Object.freeze({mode:'SYNTHETIC',after,unallocatedUnits:result.unallocatedUnits,issuanceAuthorized:false,transferAuthorized:false,marketPriceVerified:false});
}
module.exports=Object.freeze({reviewAllocation});
