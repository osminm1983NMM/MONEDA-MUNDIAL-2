const test=require('node:test');
const assert=require('node:assert/strict');
const {parseWallet,parseCreate,parseCancel,parseList}=require('../../reservation-response');
const flags={demoOnly:true,realPaymentsEnabled:false};
const id='00000000-0000-4000-8000-000000000001';
const start='2026-11-28T10:00:00.123456+00:00',end='2026-11-29T10:00:00+00:00';
const wallet={...flags,currency:'MWD',total_cents:10000,reserved_cents:6000,available_cents:4000};
const create={...flags,currency:'MWD',canPayOut:false,id,amount_cents:6000,status:'held',expires_at:end};
const row={id,currency_code:'MWD',amount_cents:6000,status:'held',created_at:start,expires_at:end,released_at:null};
test('wallet checks units and exact arithmetic',()=>{
 assert.deepEqual(parseWallet(wallet),{total:10000,reserved:6000,available:4000,currency:'MWD'});
 for(const bad of [{available_cents:4001},{reserved_cents:-1},{currency:'USD'},{total_cents:'10000'},{total_cents:Infinity},{realPaymentsEnabled:true},{demoOnly:false},{reserved_cents:10001},{total_cents:100000000001}]) assert.throws(()=>parseWallet({...wallet,...bad}));
 assert.throws(()=>parseWallet(null));
});
test('creation binds amount and blocks payout or non-MWD response',()=>{
 assert.equal(parseCreate(create,6000).id,id);
 assert.equal(parseCreate({...create,status:'cancelled'},6000).status,'cancelled');
 for(const bad of [{canPayOut:true},{currency:'USD'},{status:'paid'},{id:'fake'},{expires_at:'invalid'},{amount_cents:5000},{realPaymentsEnabled:true}]) assert.throws(()=>parseCreate({...create,...bad},6000));
 assert.throws(()=>parseCreate(create,5000));
});
test('cancel response binds target and terminal status',()=>{
 assert.deepEqual(parseCancel({...flags,id,status:'cancelled'},id),{id,status:'cancelled'});
 assert.throws(()=>parseCancel({...flags,id,status:'held'},id));
 assert.throws(()=>parseCancel({...flags,id,status:'cancelled'},'other'));
});
test('list rejects duplicates invalid dates status and pagination overflow',()=>{
 assert.equal(parseList({...flags,items:[row]})[0].amount,6000);
 assert.equal(parseList({...flags,items:[]}).length,0);
 assert.throws(()=>parseList({...flags,items:[row,row]}));
 assert.throws(()=>parseList({...flags,items:[row]},0));
 for(const bad of [{currency_code:'USD'},{released_at:end},{expires_at:start},{status:'paid'},{amount_cents:0},{id:'x'},{status:'expired',released_at:null}]) assert.throws(()=>parseList({...flags,items:[{...row,...bad}]}));
 assert.equal(parseList({...flags,items:[{...row,status:'expired',released_at:end}]})[0].status,'expired');
});
test('timestamp rejects impossible calendar dates and times; accepts leap dates',()=>{
 for(const value of ['2026-02-30T00:00:00Z','2026-02-29T00:00:00Z','2026-04-31T00:00:00Z','2026-11-28T24:00:00Z','0000-01-01T00:00:00Z','2026-11-28T00:00:00+24:00']) assert.throws(()=>parseCreate({...create,expires_at:value},6000));
 assert.equal(parseCreate({...create,expires_at:'2028-02-29T00:00:00Z'},6000).expiresAt,'2028-02-29T00:00:00Z');
});
test('list preserves PostgreSQL microsecond chronology across offsets',()=>{
 const after='2026-11-28T05:00:00.123457-05:00',before='2026-11-28T10:00:00.123455Z';
 assert.equal(parseList({...flags,items:[{...row,expires_at:after}]}).length,1);
 assert.throws(()=>parseList({...flags,items:[{...row,expires_at:before}]}));
 assert.throws(()=>parseList({...flags,items:[{...row,status:'cancelled',released_at:before}]}));
 assert.equal(parseList({...flags,items:[{...row,status:'cancelled',released_at:after}]}).length,1);
});
test('UUID case cannot conceal duplicate rows',()=>{
 const item={...row,id:'abcdef00-0000-4000-8000-000000000001'};
 assert.throws(()=>parseList({...flags,items:[item,{...item,id:item.id.toUpperCase()}]}));
});
