'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {validateReceiptHistory:decode}=require('../proposals/merchant-receipt-history-client.cjs');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',C='00000000-0000-4000-8000-000000000003';
const row=(overrides={})=>({id:'20000000-0000-4000-8000-000000000001',kind:'transfer',source_user_id:A,destination_user_id:B,amount_cents:100,created_at:'2026-11-30T15:00:00Z',receipt_status:'ordinary',...overrides});
test('verified merchant label and direction',()=>{
 const r=row({receipt_status:'merchant_verified'});
 assert.equal(decode([r],A)[0].label,'Pago comercial ficticio enviado');
 assert.equal(decode([r],B)[0].label,'Pago comercial ficticio recibido');
 assert.equal(decode([r],B)[0].sent,false);
});
test('legacy never described as confirmed receipt or ordinary transfer',()=>{
 const r=row({receipt_status:'legacy_unverified'});
 for(const id of [A,B]) assert.equal(decode([r],id)[0].label,'Movimiento histórico sin comprobante verificado');
});
test('ordinary and contribution labels remain correct',()=>{
 assert.equal(decode([row()],A)[0].label,'Transferencia enviada');
 assert.equal(decode([row()],B)[0].label,'Transferencia recibida');
 assert.equal(decode([row({kind:'contribution',destination_user_id:null})],A)[0].label,'Aportación ficticia');
});
test('reject foreign operations and unauthorized account',()=>{
 assert.throws(()=>decode([row()],C));
 assert.throws(()=>decode([],''));
 assert.throws(()=>decode([row({source_user_id:C,destination_user_id:B})],A));
});
test('reject missing or ambiguous receipt classification',()=>{
 for(const status of [null,undefined,'unknown',true,false])assert.throws(()=>decode([row({receipt_status:status})],A));
 assert.throws(()=>decode([row({is_merchant_payment:null})],A));
});
test('reject duplicates, oversized histories and malformed payloads',()=>{
 assert.throws(()=>decode([row(),row()],A));
 assert.throws(()=>decode(Array(51).fill(row()),A));
 for(const r of [null,{},row({id:'invalid'}),row({amount_cents:0}),row({amount_cents:'100'}),row({amount_cents:1.5}),row({created_at:'invalid'}),row({kind:'unknown'}),row({destination_user_id:null}),row({destination_user_id:A})])assert.throws(()=>decode([r],A));
 assert.throws(()=>decode(null,A));
});
test('contribution cannot impersonate commercial receipt',()=>{
 for(const status of ['merchant_verified','legacy_unverified'])assert.throws(()=>decode([row({kind:'contribution',destination_user_id:null,receipt_status:status})],A));
});
test('empty history and frozen projection',()=>{
 assert.deepEqual(decode([],A),[]);
 const out=decode([row({extra:'never rendered'})],A)[0];
 assert.equal(out.extra,undefined);
 assert.ok(Object.isFrozen(out));
});
