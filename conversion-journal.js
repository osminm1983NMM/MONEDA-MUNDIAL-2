// DEMO only: encrypted per-account conversion reference, never tokens or funds.
const {validPending,classifyRecovery}=require('./conversion-recovery-contract');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fields=['quoteId','fromAsset','toAsset','amountInMicro','amountOutMicro','feeOutMicro','grossOutMicro','expiresAt','provider','status','realPaymentsEnabled','priceIsReal'];
function normalized(actor,quote){
  if(!UUID.test(actor)||!validPending({userId:actor,quote},actor)||quote.status!=='quoted')
    throw Error('CONVERSION_REFERENCE_INVALID');
  return {userId:actor,quote:Object.fromEntries(fields.map(k=>[k,quote[k]]))};
}
function createConversionJournal(secure,legacy){
  const queues=new Map();
  function run(actor,work){
    if(typeof actor!=='string'||!UUID.test(actor))return Promise.reject(Error('CONVERSION_ACTOR_INVALID'));
    const key='mwd.demo.swap.v1.'+actor;
    const result=(queues.get(key)||Promise.resolve()).then(async()=>{
      if(!await secure.isAvailableAsync())throw Error('CONVERSION_SECURE_STORAGE_UNAVAILABLE');
      // A previous candidate may have an unresolved plaintext reference.
      // Do not silently discard it or start another conversion.
      if(await legacy.getItem('mwd:pending-swap:'+actor)!==null)
        throw Error('CONVERSION_LEGACY_REFERENCE_REVIEW_REQUIRED');
      const opts={keychainAccessible:secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
      const raw=await secure.getItemAsync(key,opts);
      const parse=value=>{
        if(value===null)return null;
        const item=JSON.parse(value);
        if(!validPending(item,actor))throw Error('CONVERSION_REFERENCE_INVALID');
        return normalized(actor,item.quote);
      };
      return work(key,opts,parse(raw),parse);
    });
    const tail=result.then(()=>undefined,()=>undefined);
    queues.set(key,tail);
    tail.then(()=>{if(queues.get(key)===tail)queues.delete(key);});
    return result;
  }
  const same=(a,b)=>!!a&&!!b&&JSON.stringify(a)===JSON.stringify(b);
  return Object.freeze({
    read:actor=>run(actor,(_k,_o,current)=>current),
    save:(actor,quote)=>run(actor,async(key,opts,current,parse)=>{
      const expected=normalized(actor,quote);
      if(current&&!same(current,expected))throw Error('CONVERSION_REFERENCE_CONFLICT');
      if(!current)await secure.setItemAsync(key,JSON.stringify(expected),opts);
      if(!same(parse(await secure.getItemAsync(key,opts)),expected))
        throw Error('CONVERSION_REFERENCE_NOT_SAVED');
      return expected;
    }),
    clearTerminal:(actor,quote,response)=>run(actor,async(key,opts,current)=>{
      const expected=normalized(actor,quote);
      if(!same(current,expected)||!classifyRecovery(expected,actor,response).mayClear)
        throw Error('CONVERSION_TERMINAL_STATE_UNVERIFIED');
      await secure.deleteItemAsync(key,opts);
      if(await secure.getItemAsync(key,opts)!==null)throw Error('CONVERSION_REFERENCE_NOT_CLEARED');
    })
  });
}
module.exports={createConversionJournal};
