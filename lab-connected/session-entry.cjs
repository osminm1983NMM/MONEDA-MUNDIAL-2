'use strict';
// Synthetic local entry only. Does not authenticate against the server.
function createEntryGate({isActive,clock}){
  if(typeof isActive!=='function'||typeof clock!=='function')throw Error('INVALID_ENTRY_GATE');
  let epoch=0,draft='',opened=false;
  function reset(){draft='';opened=false;return ++epoch;}
  function edit(value,source){
    if(source!==epoch||opened||!isActive()||typeof value!=='string'||value.length>72)return false;
    draft=value;return true;
  }
  function open(source){
    if(source!==epoch||opened||!isActive()||!/^fixture-[a-f0-9]{64}$/.test(draft))return null;
    const n=clock();
    if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(n+60000))return null;
    const session=Object.freeze({token:draft,expiresAtMs:n+60000});
    opened=true;draft='';
    return session;
  }
  return Object.freeze({epoch:()=>epoch,reset,edit,open});
}
module.exports=Object.freeze({createEntryGate});
