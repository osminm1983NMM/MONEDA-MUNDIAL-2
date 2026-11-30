'use strict';
// Generate a candidate App.js in memory only. No filesystem writes or hosted calls.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
function blob(text){const b=Buffer.from(text);return crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');}
function once(s,a,b){
  assert.equal(s.split(a).length,2,'unexpected integration anchor');
  return s.replace(a,()=>b);
}
function generate(app,decoder){
  assert.equal(blob(app),'876bd447c6c3eaa6c9116c54939744526e076855','unreviewed App.js baseline');
  assert.equal(blob(decoder),'f9d927515a678bce3ecf385e066a2c73d9ebfdca','unreviewed receipt decoder');
  let out=once(app,"import { availableWalletCents, canStartVerifiedWalletOperation } from './wallet-availability';",
    "import { availableWalletCents, canStartVerifiedWalletOperation } from './wallet-availability';\nimport { validateReceiptHistory } from './merchant-receipt-history-client';\n\n// Release gate: keep false until hosted v2 receipt endpoint and session boundary are approved.\nconst DEMO_RECEIPT_HISTORY_V2_ENABLED = false;");
  out=once(out,"        supabase.from('mwd_operations')\n          .select('id,kind,source_user_id,destination_user_id,amount_cents,created_at')\n          .or(\x60source_user_id.eq.\x24{id},destination_user_id.eq.\x24{id}\x60)\n          .order('created_at', { ascending: false }).limit(50).abortSignal(signal),",
    "        DEMO_RECEIPT_HISTORY_V2_ENABLED\n          ? supabase.rpc('mwd_history_receipts_v2_demo').abortSignal(signal)\n          : supabase.from('mwd_operations')\n            .select('id,kind,source_user_id,destination_user_id,amount_cents,created_at')\n            .or(\x60source_user_id.eq.\x24{id},destination_user_id.eq.\x24{id}\x60)\n            .order('created_at', { ascending: false }).limit(50).abortSignal(signal),");
  out=once(out,"      verifiedWalletRef.current = w.data;\n      setWallet(w.data);\n      setOperations(h.data || []);",
    "      // Reject the entire snapshot if v2 history is invalid; never downgrade a failed v2 read.\n      const nextOperations = DEMO_RECEIPT_HISTORY_V2_ENABLED ? validateReceiptHistory(h.data, id) : (h.data || []);\n      verifiedWalletRef.current = w.data;\n      setWallet(w.data);\n      setOperations(nextOperations);");
  out=once(out,"                const sent = op.kind === 'contribution' || op.source_user_id === userId;\n                const label = op.kind === 'contribution' ? 'Aportación ficticia' :\n                  sent ? 'Transferencia enviada' : 'Transferencia recibida';",
    "                const sent = DEMO_RECEIPT_HISTORY_V2_ENABLED ? op.sent : (op.kind === 'contribution' || op.source_user_id === userId);\n                const label = DEMO_RECEIPT_HISTORY_V2_ENABLED ? op.label : (op.kind === 'contribution' ? 'Aportación ficticia' :\n                  sent ? 'Transferencia enviada' : 'Transferencia recibida');");
  // This is a two-file candidate. Metro gets a normal .js module, not a .cjs extension.
  return Object.freeze({app:out,module:decoder});
}
if(require.main===module){
  const candidate=generate(fs.readFileSync(path.join(root,'App.js'),'utf8'),fs.readFileSync(path.join(__dirname,'merchant-receipt-history-client.cjs'),'utf8'));
  process.stdout.write(JSON.stringify(candidate,null,2)+'\n');
}
module.exports={generate,blob};
