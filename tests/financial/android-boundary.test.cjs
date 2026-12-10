'use strict';
// Integrated LAB source checkpoint: reservation candidate 5d1b0abc (PR 142,
// six successful workflows) plus hosted candidate 9600fd96 (PR 141).
// App and six new root files pinned after successful integrated Android checks
// 46296078811, 46296078748, 46296078799 and 46296078733.
// This is NOT a verified APK baseline. Existing hosted/unified hashes are unchanged.
// Candidate 30 Nov: remittance selection and reservation read consistency inputs repinned; new CI and physical acceptance required. Historical APK remains frozen.
// Dec 2 candidate: reviewed App.js changes in 95bae861 and c85c8816; new CI and APK acceptance required.
// Dec 3: privacy gate and delayed-response fence reviewed; CI 47257643955 passed 27 handler cases. New integrated validation and APK required.
// Dependency repair run 46993946534: zero audit findings, Expo install check and Android export passed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
// Dec 10 physical-acceptance candidate: reviewed disclosure, history, active header and smoke labels. New CI required; previous APK remains frozen.
// Dependency trial 48569271584: exact audited manifest and lock; native build remains required.
// Integrated recovery draft: candidate-only source pins. No passing CI or APK certification.
const expected={
  "App.js": "4d8043e551c54502130e6b94d9d4b9a01e4c5998",
  "recovery-quarantine.js": "195a64bffb8d55e1ce3888068841766da930c864",
  "ReservationReadScreen.js": "4e2b1000ff6ebcfd24acf438380fadb670961468",
  "reservation-reader.js": "a3523d7fee687bed591e0c146ef4a281ee87bedf",
  "reservation-response.js": "6a032d1963b09d7a847fa17191c689f08a25ec98",
  "reservation-writer.js": "ca9d7e3773f4a43030fdaca96080078700769949",
  "wallet-availability.js": "fb1b1e47e3e434f288e55bcd8e00c84225aabfde",
  "wallet-availability.test.js": "910919f2c52ecc415c4e6b8a11c979f6ebff8020",
  "PartnerRegistryScreen.js": "30ced7d02450f08c26512fa06d630e0db6a070c0",
  "RemittanceQuoteScreen.js": "47b40d49567990e702886f5fe771c2e302261fb2",
  "app.json": "ca7d5498f8e7831f4553074f6a8683d57881fb9c",
  "auth-storage.js": "56c08654c79860615322084e3f6e64af11684263",
  "eas.json": "d338997611e261bc328d9055db9eb387d60721dd",
  "package-lock.json": "62a2024a1937be6243c710814c0b965813f594d7",
  "package.json": "193b7c5061c6dbf923093335a473dd6bc5159258",
  "remittance-quote.js": "d7643131307fae5b643073317a9178ec4ab4932e"
};
// Reviewed hosted artifacts only. Pin the manual HTTPS proof separately by exact blob; arbitrary files remain forbidden.
const hostedArtifacts={
  "financial-hosted/verify-https.cjs": "f57f9cd51719a1d625ff2a69db8c65b663cab455",
  "financial-hosted/mwd_hosted_private_boundary.sql": "c30c18e48f383cac8fb5a048562752fd944a017d",
  "financial-hosted/mwd_hosted_status_reader.sql": "a6214a55bf4406b5fe4ef231cd72916f9ce30871",
  "financial-hosted/mwd_hosted_synthetic_multicurrency.sql": "776e826ccd69cac89c7d4049efe9903c518de40a",
  "financial-hosted/verify_synthetic_multicurrency.sql": "2a5dc1132175447b4fa1f3407382bcad2d21cf44",
  "financial-hosted/mwd_hosted_ledger_status_bridge.sql": "e5a55012042819747bb649868490dd3246c77a04",
  "financial-hosted/verify_ledger_status_bridge.sql": "0e33d90d56e0674040808b2895c2bd5f3f16677b",
  "financial-hosted/mwd_hosted_authenticated_status.sql": "bf172d3769e8075b35ca742a4f9e2220e14e6a42",
  "financial-hosted/verify_authenticated_status.sql": "2717372105a5eafd9afb7948358271168e5ed32e",
  "financial-sandbox/sql/mwd_lab_session_identity.sql": "53fb1e1648686fdae2a2c7f23c27bc7f8adcc7b3",
  "financial-sandbox/sql/mwd_lab_wallet_snapshot.sql": "9fe113158f0b22dc049892311a7a4e838928a3d9"
};
// Unified APK entry points, shared client contracts and build/smoke inputs.
// Candidate 3 Dec: only the hosted status client input is repinned for the
// reviewed HTTP 404 fix. The earlier verified APK remains frozen at its own revision.
// This checkpoint requires new CI and APK acceptance; no historical APK is certified by it.
// Dec 10: exact unified recovery redirect authorized; repeat staging/PKCE checks and native acceptance.
const unifiedInputs={
 ".github/workflows/unified-hardened-apk.yml": "9d20754e1cafee4d8c73ab3d2148c244f79c909f",
 "financial-sandbox/digital-coin-portfolio-client.cjs": "46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1",
 "financial-sandbox/digital-coin-portfolio-contract.cjs": "386bd94d9405a8d6eeffb5375e23924b8ba48ad4",
 "financial-sandbox/mobile/digital-coin-portfolio-expo.js": "6c107f094442f4acec1fbccb2dae754ac4896827",
 "financial-sandbox/mobile/digital-coin-portfolio-host.js": "e297764007626bbd6fcec82b5ff7758dcae9aadd",
 "financial-sandbox/mobile/digital-coin-portfolio-panel.js": "255b71c3ed20fa21d10c464e0ef7a52023646215",
 "financial-sandbox/mobile/hosted-lab-app.json": "f8c3c7f194730b3d295a0cf6383533fdeea875ef",
 "financial-sandbox/mobile/hosted-lab-entry.jsx": "5c2d27af662d7bb742d04af32d7fc35da69e4702",
 "financial-sandbox/mobile/hosted-session-fence.js": "31492ddc83979001204152f70b6808a223a3d89e",
 "financial-sandbox/mobile/order-status-expo.js": "c2dada5b657872302cf25f261d2caa9a86a630ce",
 "financial-sandbox/mobile/remittance-status-host.js": "c047a665e30ac61297109840dde1826f8a0e99be",
 "financial-sandbox/mobile/remittance-status-panel.js": "87ef44d9e2e9e80b71787ed1c959b125e7d85a3d",
 "financial-sandbox/mobile/unified-lab-entry.jsx": "223a3e10933ec92b14c936e9bdeb85aac08f59c8",
 "financial-sandbox/mobile/unified-mode-latch.cjs": "5bf426b7ea63cd3e4c0a8b07afa6c947f321c044",
 "financial-sandbox/order-status-client.cjs": "4ac372e73fe7d0d022aa7bfcdcd202b870d040f9",
 "financial-sandbox/order-status-contract.cjs": "266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7",
 "financial-sandbox/order-status-presentation.cjs": "61c98dbebe835487f01e87559f3316a6531cc492",
 "financial-sandbox/order-status-route.cjs": "af4e2073373e1bcfa3a1882759f5799c86e01bc6",
 "scripts/smoke-unified-lab.py": "cf952015fc3bce810f548221cb9784d950b1d2d7",
 "scripts/stage-unified-lab.cjs": "3220b8c450ac5b2e0914b7ae9c4cb3a783293def"
};
function blobSha(bytes){
 return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
function assertMobileBoundary(tracked,read){
 const rootFiles=tracked.filter(p=>!p.includes('/')).sort();
 assert.deepEqual(rootFiles,Object.keys(expected).sort(),'Root mobile inventory changed; review Android baseline');
 const allowedDirectories=new Set(['.github','database','docs','scripts','tests','financial-sandbox']);
 for(const p of tracked.filter(p=>p.includes('/'))){
  if(p.startsWith('financial-hosted/')||p.startsWith('financial-sandbox/sql/')){
   assert.ok(Object.hasOwn(hostedArtifacts,p),'Unreviewed hosted file: '+p);
   assert.equal(blobSha(read(p)),hostedArtifacts[p],'Hosted artifact changed: '+p);
  }else assert.ok(allowedDirectories.has(p.split('/')[0]),'Unreviewed root directory: '+p);
 }
 const mobile=tracked.filter(p=>p.startsWith('financial-sandbox/mobile/')).sort();
 assert.deepEqual(mobile,Object.keys(unifiedInputs).filter(p=>p.startsWith('financial-sandbox/mobile/')).sort(),'Unified mobile inventory changed');
 for(const p of Object.keys(unifiedInputs)){
  assert.ok(tracked.includes(p),'Unified build input missing: '+p);
  assert.equal(blobSha(read(p)),unifiedInputs[p],'Unified build input changed: '+p);
 }
 for(const p of Object.keys(hostedArtifacts))assert.ok(tracked.includes(p),'Reviewed hosted artifact missing: '+p);
 for(const p of rootFiles){
  const data=read(p);
  assert.equal(blobSha(data),expected[p],'Mobile source/config changed: '+p);
 }
}
test('integrated LAB preserves the reviewed Android source checkpoint byte-for-byte',()=>{
 const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
 assertMobileBoundary(tracked,p=>{
  const name=path.join(root,p);
  assert.ok(fs.lstatSync(name).isFile(),'Not a regular source file: '+p);
  return fs.readFileSync(name);
 });
});
test('boundary rejects changed source and unreviewed new root paths',()=>{
 const paths=[...Object.keys(expected),...Object.keys(hostedArtifacts),...Object.keys(unifiedInputs)],read=p=>fs.readFileSync(path.join(root,p));
 assert.throws(()=>assertMobileBoundary([...paths,'metro.config.js'],read),/inventory changed/);
 assert.throws(()=>assertMobileBoundary([...paths,'unreviewed/index.js'],read),/Unreviewed root directory/);
 assert.throws(()=>assertMobileBoundary(paths,p=>p==='App.js'?Buffer.concat([read(p),Buffer.from(' ') ]):read(p)),/Mobile source\/config changed: App.js/);
 assert.throws(()=>assertMobileBoundary(paths.filter(p=>p!=='package-lock.json'),read),/inventory changed/);
 for(const file of ['ReservationReadScreen.js','reservation-reader.js','reservation-response.js','reservation-writer.js','wallet-availability.js','wallet-availability.test.js','recovery-quarantine.js']){
  assert.throws(()=>assertMobileBoundary(paths.filter(p=>p!==file),read),/inventory changed/);
  assert.throws(()=>assertMobileBoundary(paths,p=>p===file?Buffer.concat([read(p),Buffer.from(' ')]):read(p)),/Mobile source\/config changed/);
 }
 assert.throws(()=>assertMobileBoundary([...paths,'financial-hosted/index.js'],read),/Unreviewed hosted file/);
 assert.throws(()=>assertMobileBoundary([...paths,'financial-hosted/unreviewed.sql'],read),/Unreviewed hosted file/);
 assert.throws(()=>assertMobileBoundary([...paths,'financial-sandbox/sql/unreviewed.sql'],read),/Unreviewed hosted file/);
 for(const file of Object.keys(hostedArtifacts)){
  assert.throws(()=>assertMobileBoundary(paths.filter(p=>p!==file),read),/Reviewed hosted artifact missing/);
  assert.throws(()=>assertMobileBoundary(paths,p=>p===file?Buffer.concat([read(p),Buffer.from(' ')]):read(p)),/Hosted artifact changed/);
 }
});

test('frozen unified build rejects new mobile files and altered shared inputs',()=>{
 const paths=[...Object.keys(expected),...Object.keys(hostedArtifacts),...Object.keys(unifiedInputs)],read=p=>fs.readFileSync(path.join(root,p));
 assert.throws(()=>assertMobileBoundary([...paths,'financial-sandbox/mobile/unreviewed.js'],read),/Unified mobile inventory changed/);
 for(const p of Object.keys(unifiedInputs)){
  assert.throws(()=>assertMobileBoundary(paths.filter(x=>x!==p),read),/Unified (mobile inventory changed|build input missing)/);
  assert.throws(()=>assertMobileBoundary(paths,x=>x===p?Buffer.concat([read(x),Buffer.from(' ')]):read(x)),/Unified build input changed/);
 }
});
