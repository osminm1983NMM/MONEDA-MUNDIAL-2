#!/usr/bin/env node
'use strict';
// Manual read-only source gate for the independent six-pillar offline Android candidate.
// Requires separate owner authorization. Not a build, runtime or manifest test.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const pins=Object.freeze({
  "OfflineTrackingApp.js": "7b551fde7a309af8ee7949ed9c1c9f28ae4e265d",
  "App.js": "3502c7f1a0433fc3b2cd5936182d46d934959f79",
  "app.json": "5072ff8a09160e3dd9005823c0bcfaf4cc352ae6",
  "ConnectedDemoCandidate.manual.jsx": "cc9cd9872a4c70714287964157ef4e6252ff3f5a",
  "OfflineRemittanceTracking.js": "b1ce72a76cba4610750e0108dfed659076a2efae",
  "OfflineDigitalAssetsPreview.js": "1dc276d28b6d05fdf1ef3cb6eb540cfbb78557b7",
  "scripts/proposals/mwd-remittance-tracking-view.manual.cjs": "0337dfd1c6f17705cd0910c649fbeeed840aad92",
  "scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs": "7943e0b04b654aede686505315fa79aae28fbb7d",
  "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs": "19e01ff4c2bc638ae097e9c99d763d9e3dbcf00b",
  "scripts/proposals/mwd-tracking-decimal-quote.manual.cjs": "8508a99639ae7d8be46ecadf867c7839f15122a5",
  "scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs": "1ef4522d705bf2d9cdb7c7391fb5e6b8fd88ff41",
  "scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs": "cf5b9490b67db9401e8518909ddcc4522c29a7b5",
  "scripts/proposals/mwd-remittance-receipt-session.manual.cjs": "c90dc426ad49c4e4e815ebc844a562994dfd6f02",
  "scripts/proposals/mwd-digital-assets-view.manual.cjs": "8bdd0f0b4441f491fdc80f913e02d9c571a8fcce",
  "scripts/proposals/mwd-stable-redemption-transition.manual.cjs": "882c4df4f8a51e9e6c820a2b0750eb4b6f0e8cfc",
  "scripts/proposals/mwd-variable-allocation-transition.manual.cjs": "f799951a31e9366bd8ddca45b297fb9d129235bf",
  "scripts/proposals/mwd-offline-financial-fixture.manual.cjs": "fa38fce9cf381e0b9013f373db44cb2b6686162f",
  "scripts/proposals/check-mwd-tracking-decimal-receipts-assets.manual.cjs": "54302ede6ec36316281136679d9e06bd76b7f6a0",
  "package.json": "7bc12777e85d0c6bc94c6d223715faf7d092c865",
  "package-lock.json": "4f5077ce746b0f042e7ce88b85d9212f0b81bb9b",
  "eas.json": "d338997611e261bc328d9055db9eb387d60721dd",
  "scripts/proposals/mwd-tracking-scenario-accounting.manual.cjs": "fc3e2ca41b01c08bbed7a11c020ec91bc40df051",
  "scripts/proposals/check-mwd-tracking-scenario-accounting.manual.cjs": "840da6f170f34228ade31623d59f793ef30e7f40",
  "scripts/proposals/mwd-remittance-complete-reconciliation.manual.cjs": "1ca10b376c5d758576966552ad91a11994e164dc",
  "scripts/proposals/mwd-remittance-dual-reconciliation.manual.cjs": "2774e7b780ab3e1d7160ce5fc8b1705ffe141b90",
  "scripts/proposals/mwd-remittance-refund-reconciliation.manual.cjs": "73aacbdd5130fdc21a02febb6094d36ef7183a97",
  "scripts/proposals/mwd-remittance-funding-reconciliation.manual.cjs": "0052376b7637fa3bfba5b5be75b925bf3bf69034",
  "scripts/proposals/mwd-remittance-payout-reconciliation.manual.cjs": "73466ffb8b98d1a1c5de83b637e4163b479fefe3",
  "OfflineSixPillarApp.draft.jsx": "7571c6a4c42216046986219de77b053c9e5b2a91",
  "OfflineSixPillarRemittanceTracking.draft.jsx": "ac93f368efeb33182058deb59ed436bfc7e595db",
  "OfflineThreePillarPreviews.draft.jsx": "3c381bce57af6acd29f336fe1e88855d7293f1a5",
  "pay/transferIntent.js": "5c55b797531f57faf13a8f267d8f606a4c88cf48",
  "pay/recipientInput.js": "22c4892d6af2815952c2033c228218243e3a8013",
  "nexus/commitment.js": "aabaa8f6846c0784afe79bc85747c9c19314217d",
  "nexus/request.js": "0d42eb693e8aded5325b1a94e4e08c4179d5fb8c",
  "nexus/allocation.js": "9bfdbc9ba634f07b351932796843733e7b9a7388",
  "nexus/consentPreview.js": "3989e4a93f9c5f690bb28f5dc6f3ac2327a6375f",
  "intelligence/goalPlan.js": "9413811a9719a82e2206f7f9fa370ae2ef4cf6d8",
  "intelligence/budget.js": "59bb65953bf2bbd49d22ce13c8c3b329ed791df3",
  "intelligence/scenario.js": "3b6baa27cc03580ab8b86bd6043814006374b608",
  "scripts/proposals/mwd-three-pillar-local-preview.draft.js": "de06b0d97feb33373da628e4d2c0a37799f32c6d",
  "scripts/proposals/check-mwd-three-pillar-local-preview.draft.mjs": "e86d6472d4fca4eba15a18a73c20a6d89a23115f",
  "scripts/proposals/run-mwd-three-pillar-local-preview.draft.cjs": "29ea8073d2585e3de95fd384705ea0a265ba09a7"
});
const blocked=['INTERNET','ACCESS_NETWORK_STATE','USE_BIOMETRIC','USE_FINGERPRINT',
 'SYSTEM_ALERT_WINDOW','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','RECORD_AUDIO','CAMERA',
 'READ_CONTACTS','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION'].map(x=>'android.permission.'+x);
function requireCondition(ok){if(!ok)throw new Error('source gate mismatch');}
function git(...args){return execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});}
function bytes(relative){
 const absolute=path.resolve(root,relative);
 requireCondition(absolute.startsWith(root+path.sep)&&fs.realpathSync(absolute)===absolute&&fs.lstatSync(absolute).isFile());
 return fs.readFileSync(absolute);
}
function blobHash(payload){
 return crypto.createHash('sha1').update('blob '+payload.length+'\0').update(payload).digest('hex');
}
function main(){
 requireCondition(process.argv.length===3&&process.argv[2]==='MWD_SIX_PILLAR_OFFLINE_SOURCE_GATE_AUTHORIZED');
 requireCondition(fs.realpathSync(process.cwd())===fs.realpathSync(root)&&git('rev-parse','--show-toplevel').trim()===root);
 requireCondition(git('status','--porcelain','--untracked-files=all').trim()==='');
 requireCondition(!fs.existsSync(path.join(root,'android'))&&!fs.existsSync(path.join(root,'ios')));
 for(const name of fs.readdirSync(root)){
  requireCondition(!/^(?:app|metro|babel)\.config(?:\.|$)/.test(name));
 }
 for(const [file,digest] of Object.entries(pins))requireCondition(blobHash(bytes(file))===digest);
 const config=JSON.parse(bytes('app.json').toString('utf8')).expo;
 const pkg=JSON.parse(bytes('package.json').toString('utf8'));
 requireCondition(pkg.main==='node_modules/expo/AppEntry.js'&&config.android.package==='com.monedamundial.app.reconcilelab');
 requireCondition(config.android.allowBackup===false&&Array.isArray(config.android.blockedPermissions)&&
  blocked.every(permission=>config.android.blockedPermissions.includes(permission))&&
  config.plugins===undefined&&config.android.permissions===undefined);
 // App.js and both offline UI graphs are pinned by exact Git blob hash.
 requireCondition(Object.keys(pins).length===43);
 // ConnectedDemoCandidate.manual.jsx is archival; it is not an entry dependency.
 console.log(JSON.stringify({status:'SIX_PILLAR_PINNED_SOURCE_READY',pinnedFiles:Object.keys(pins).length,
  financialTestsExecuted:0,apkBuilt:false,manifestInspected:false,runtimeVerified:false}));
}
try{main();}catch{console.error(JSON.stringify({status:'SIX_PILLAR_SOURCE_GATE_BLOCKED',financialTestsExecuted:0,apkBuilt:false}));process.exitCode=2;}
