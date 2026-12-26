#!/usr/bin/env node
'use strict';
// Manual read-only source gate for the independent Android tracking candidate.
// Requires separate owner authorization. Not a build, runtime or manifest test.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const pins=Object.freeze({
 "OfflineTrackingApp.js":"ee4c2d0869ae520f41ee2dca8d269d5d8c8c34a6",
 "App.js":"94847606b7f6303711022245a5e82fb53c43a07f",
 "app.json":"5072ff8a09160e3dd9005823c0bcfaf4cc352ae6",
 "ConnectedDemoCandidate.manual.jsx":"cc9cd9872a4c70714287964157ef4e6252ff3f5a",
 "OfflineRemittanceTracking.js":"bebdcf89bd1bf501733f64f0ffa650dd179bac2b",
 "OfflineDigitalAssetsPreview.js":"c7f8b3898d77a20a139e1504469b66b335376182",
 "scripts/proposals/mwd-remittance-tracking-view.manual.cjs":"0337dfd1c6f17705cd0910c649fbeeed840aad92",
 "scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs":"7943e0b04b654aede686505315fa79aae28fbb7d",
 "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs":"19e01ff4c2bc638ae097e9c99d763d9e3dbcf00b",
 "scripts/proposals/mwd-tracking-decimal-quote.manual.cjs":"8508a99639ae7d8be46ecadf867c7839f15122a5",
 "scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs":"1ef4522d705bf2d9cdb7c7391fb5e6b8fd88ff41",
 "scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs":"cf5b9490b67db9401e8518909ddcc4522c29a7b5",
 "scripts/proposals/mwd-remittance-receipt-session.manual.cjs":"c90dc426ad49c4e4e815ebc844a562994dfd6f02",
 "scripts/proposals/mwd-digital-assets-view.manual.cjs":"8bdd0f0b4441f491fdc80f913e02d9c571a8fcce",
 "scripts/proposals/mwd-stable-redemption-transition.manual.cjs":"882c4df4f8a51e9e6c820a2b0750eb4b6f0e8cfc",
 "scripts/proposals/mwd-variable-allocation-transition.manual.cjs":"f799951a31e9366bd8ddca45b297fb9d129235bf",
 "scripts/proposals/mwd-offline-financial-fixture.manual.cjs":"fa38fce9cf381e0b9013f373db44cb2b6686162f",
 "scripts/proposals/check-mwd-tracking-decimal-receipts-assets.manual.cjs":"54302ede6ec36316281136679d9e06bd76b7f6a0",
 "package.json":"7bc12777e85d0c6bc94c6d223715faf7d092c865",
 "package-lock.json":"4f5077ce746b0f042e7ce88b85d9212f0b81bb9b",
 "eas.json":"d338997611e261bc328d9055db9eb387d60721dd"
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
 requireCondition(process.argv.length===3&&process.argv[2]==='MWD_TRACKING_SOURCE_GATE_AUTHORIZED');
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
 // App.js and the offline input graph above are pinned by exact Git blob hash.
 // ConnectedDemoCandidate.manual.jsx is archival; it is not an entry dependency.
 console.log(JSON.stringify({status:'PINNED_SOURCE_READY',pinnedFiles:Object.keys(pins).length,
  financialTestsExecuted:0,apkBuilt:false,manifestInspected:false,runtimeVerified:false}));
}
try{main();}catch{console.error(JSON.stringify({status:'SOURCE_GATE_BLOCKED',financialTestsExecuted:0,apkBuilt:false}));process.exitCode=2;}
