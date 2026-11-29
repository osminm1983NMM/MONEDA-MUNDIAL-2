'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {parseReceiptHistory:parse}=require('../../financial-sandbox/receipt-history-contract.cjs');
const A='aaaaaaaa-0000-4000-8000-000000000001',B='bbbbbbbb-0000-4000-8000-000000000002',C='cccccccc-0000-4000-8000-000000000003';
const row={id:'dddddddd-0000-4000-8000-000000000004',kind:'transfer',source_user_id:A,destination_user_id:B,amount_cents:100,created_at:'2024-02-29T12:00:00.123456+00:00',receipt_status:'ordinary'};
test('verified direction and explicit legacy uncertainty',()=>{
 a.equal(parse([row],A)[0].label,'Transferencia enviada');
 a.equal(parse([row],B)[0].label,'Transferencia recibida');
 const merchant={...row,receipt_status:'merchant_verified'};
 a.equal(parse([merchant],A)[0].label,'Pago comercial verificado');
 a.equal(parse([merchant],B)[0].label,'Cobro comercial verificado');
 a.equal(parse([{...row,receipt_status:'legacy_unverified'}],A)[0].label,'Movimiento histórico sin recibo verificado');
 a.deepEqual(parse([],A),[]);
});
test('reject foreign, invalid or ambiguous identity and case-variant duplicate',()=>{
 for(const rows of [[row],[{...row,id:'not-a-uuid'}],[{...row,destination_user_id:A}],[{...row,destination_user_id:null}],[row,{...row,id:row.id.toUpperCase()}]]){
  a.throws(()=>parse(rows,rows[0]===row&&rows.length===1?C:A),/no verificable/);
 }
 a.throws(()=>parse([],null),/no verificable/);
});
test('reject unverified boolean, extra fields, contribution misuse and invalid amount',()=>{
 for(const patch of [{receipt_status:null},{receipt_status:'unknown'},{is_merchant_payment:true},{kind:'contribution'},{kind:'contribution',destination_user_id:null,receipt_status:'merchant_verified'},{amount_cents:0},{amount_cents:1.5},{amount_cents:100000000001}]){
  a.throws(()=>parse([{...row,...patch}],A),/no verificable/);
 }
 a.equal(parse([{...row,kind:'contribution',destination_user_id:null}],A)[0].label,'Aportación ficticia');
});
test('reject normalized impossible calendar dates and noncontract timestamps',()=>{
 for(const created_at of ['2025-02-29T00:00:00Z','2024-04-31T00:00:00Z','2024-01-01T24:00:00Z','2024-01-01','2024-01-01T00:00:00.1234567Z']){
  a.throws(()=>parse([{...row,created_at}],A),/no verificable/);
 }
 a.equal(parse([row],A)[0].created_at,row.created_at);
});
test('reject malformed lists and missing fields atomically',()=>{
 for(const rows of [null,{},Array(51).fill(row),[row,{...row,id:null}], [Object.fromEntries(Object.entries(row).filter(([k])=>k!=='receipt_status'))]])a.throws(()=>parse(rows,A),/no verificable/);
});
