// DEMO Honduras only. Never store a pickup code or a session token.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const amount=x=>Number.isSafeInteger(x)&&x>=100&&x<=100000;
function record(actor,p){
  if(!uuid(actor)||!p||p.actor!==actor||!uuid(p.id)||!amount(p.cents)||p.country!=='HN'||p.v!==1)
    throw Error('PICKUP_REFERENCE_INVALID');
  return Object.freeze({v:1,actor,id:p.id,cents:p.cents,country:'HN'});
}
function matchesPickup(p,response,orders){
  if(!p||!response||!['created','already_created'].includes(response.status)||
      !uuid(response.orderId)||response.realPaymentsEnabled!==false)return false;
  if(response.status==='created'&&(response.amountCents!==p.cents||
      response.destinationCountry!==p.country||response.isFunded!==false||response.canPayOut!==false))return false;
  if(!Array.isArray(orders))return false;
  const matches=orders.filter(o=>o?.orderId===response.orderId);
  return matches.length===1&&matches[0].amountCents===p.cents&&matches[0].destinationCountry===p.country;
}
function createPickupJournal(secure,legacy){
  const queues=new Map();
  function run(actor,work){
    if(!uuid(actor))return Promise.reject(Error('PICKUP_ACTOR_INVALID'));
    const key='mwd.demo.pickup.v1.'+actor.toLowerCase();
    const result=(queues.get(key)||Promise.resolve()).then(async()=>{
      if(!await secure.isAvailableAsync())throw Error('PICKUP_SECURE_STORAGE_UNAVAILABLE');
      if(await legacy.getItem('mwd_pending_pickup:'+actor)!==null)
        throw Error('PICKUP_LEGACY_REFERENCE_REVIEW_REQUIRED');
      const opts={keychainAccessible:secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
      const parse=raw=>raw===null?null:record(actor,JSON.parse(raw));
      return work(key,opts,parse(await secure.getItemAsync(key,opts)),parse);
    });
    const tail=result.then(()=>undefined,()=>undefined);
    queues.set(key,tail);
    tail.then(()=>{if(queues.get(key)===tail)queues.delete(key);});
    return result;
  }
  const same=(a,b)=>!!a&&!!b&&JSON.stringify(a)===JSON.stringify(b);
  return Object.freeze({
    read:actor=>run(actor,(_k,_o,current)=>current),
    save:(actor,p)=>run(actor,async(key,opts,current,parse)=>{
      const expected=record(actor,p);
      if(current&&!same(current,expected))throw Error('PICKUP_REFERENCE_CONFLICT');
      if(!current)await secure.setItemAsync(key,JSON.stringify(expected),opts);
      if(!same(parse(await secure.getItemAsync(key,opts)),expected))throw Error('PICKUP_REFERENCE_NOT_SAVED');
      return expected;
    }),
    clearConfirmed:(actor,p,response,orders)=>run(actor,async(key,opts,current)=>{
      if(!same(current,record(actor,p))||!matchesPickup(p,response,orders))
        throw Error('PICKUP_CONFIRMATION_UNVERIFIED');
      await secure.deleteItemAsync(key,opts);
      if(await secure.getItemAsync(key,opts)!==null)throw Error('PICKUP_REFERENCE_NOT_CLEARED');
    })
  });
}
module.exports={createPickupJournal,matchesPickup};
