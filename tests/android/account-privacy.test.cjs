const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('App.js','utf8');
const guard=source.match(/: (authLoading \|\| !initialLinkReady \|\| !quarantineReady \|\| \(session && \(userId !== preparedUserId \|\| sessionRevision !== preparedSessionRevision\)\)) \? <ActivityIndicator/);
assert.ok(guard,'Missing account render guard');
const loading=new Function('authLoading','session','userId','preparedUserId','sessionRevision','preparedSessionRevision','initialLinkReady=true','quarantineReady=true','return Boolean('+guard[1]+');');
test('A to B hides private screens before reset',()=>assert.equal(loading(false,{user:{id:'B'}},'B','A',0,0),true));
test('initial authenticated session waits for reset',()=>assert.equal(loading(false,{user:{id:'A'}},'A',null,0,0),true));
test('same prepared account passes the account-generation gate',()=>assert.equal(loading(false,{user:{id:'A'}},'A','A',0,0),false));
test('signed out shows login without waiting for old account',()=>assert.equal(loading(false,null,undefined,'A',1,0),false));
test('initial loading always hides private screens',()=>assert.equal(loading(true,{user:{id:'A'}},'A','A',0,0),true));
test('reset clears private data and references before marking account prepared',()=>{
 const start=source.indexOf('// No reutilizar identificadores de operaciones entre cuentas diferentes.');
 const end=source.indexOf('}, [userId, sessionRevision, quarantineReady, quarantineBlocked, initialLinkReady]);',start);
 const effect=source.slice(start,end);
 assert.ok(start>=0 && end>start);
 const ready=effect.indexOf('setPreparedUserId(userId || null);');
 assert.ok(ready>=0);
 assert.ok(effect.indexOf('setPreparedSessionRevision(sessionRevision);')>ready);
 for(const marker of ['pendingRef.current = null;','pickupPendingRef.current = null;','setWallet(null);','setOperations([]);','setAdminRole(null);','setSwapWallet(null);','swapQuoteRef.current = null;','setSwapQuote(null);','setPickupOrders([]);','setPickupResult(null);','setPendingOperation(null);','setPendingPickup(null);','setRecipientCode(\'\');','setAmount(\'\');','setPickupAmount(\'\');']) {
  const i=effect.indexOf(marker);assert.ok(i>=0 && i<ready,marker);
 }
 assert.ok(effect.indexOf('refreshAccount(userId);')>ready);
 assert.ok(effect.indexOf('recoverPendingOperation(userId);')>ready);
});
test('render does not restore a quote belonging to previous account',()=>assert.ok(source.includes('swapQuoteRef.current = !accountPrivacyRef.current.blocked && userId === preparedUserId && sessionRevision === preparedSessionRevision && !recoveryActorRef.current ? swapQuote : null;')));

test('same account with an unprepared session generation hides private screens',()=>assert.equal(loading(false,{user:{id:'A'}},'A','A',2,0),true));

test('private screens also require the current account privacy gate',()=>{assert.match(source,/accountPrivacyBlocked && screen !== 'CambiarContraseña'/);});

test('initial link and quarantine must both be ready before account content',()=>{assert.equal(loading(false,{user:{id:'A'}},'A','A',0,0,false,true),true);assert.equal(loading(false,{user:{id:'A'}},'A','A',0,0,true,false),true);});
