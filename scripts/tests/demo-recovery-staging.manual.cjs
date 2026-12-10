'use strict';
// Differential staging check for proposed Android recovery, not an APK build.
// No network, no real account, no modification of the source checkout.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {stage,scheme}=require('../stage-unified-lab.cjs');
const root=path.resolve(__dirname,'../..');
test('proposed quarantine survives unified staging without changing financial mode',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-recovery-stage-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const files=['app.json','financial-sandbox/mobile/hosted-lab-entry.jsx','financial-sandbox/mobile/unified-lab-entry.jsx'];
 for(const rel of files){const target=path.join(tmp,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(root,rel),target);}
 const helper=path.join(root,'recovery-quarantine.js');
 fs.copyFileSync(path.join(root,'App.js'),path.join(tmp,'App.js'),fs.constants.COPYFILE_EXCL);
 fs.copyFileSync(helper,path.join(tmp,'recovery-quarantine.js'),fs.constants.COPYFILE_EXCL);
 const syntheticRevision='a'.repeat(40);
 stage(tmp,syntheticRevision);
 const read=p=>fs.readFileSync(path.join(tmp,p),'utf8');
 const demo=read('DemoApp.jsx');
 const config=JSON.parse(read('app.json')).expo;
 assert.equal(config.scheme,scheme);
 assert.equal(config.android.package,scheme);
 assert.equal(config.android.allowBackup,false);
 assert.ok(demo.includes("const PASSWORD_RESET_REDIRECT = '"+scheme+"://auth/reset-password';"));
 assert.ok(demo.includes("import { createRecoveryQuarantine } from './recovery-quarantine';"));
 assert.equal(read('recovery-quarantine.js'),fs.readFileSync(helper,'utf8'));
 assert.ok(demo.indexOf('await recoveryQuarantine.begin()')<demo.indexOf('await supabase.auth.exchangeCodeForSession(code)'));
 assert.ok(demo.includes("await recoveryQuarantine.resolve(generation, 'signed-out-no-session')"));
 assert.ok(demo.includes('const isFinancialAction ='));
 assert.ok(demo.includes('mwd_conversion_reconcile_demo'));
 assert.ok(demo.includes('initialLinkReadyRef'));
 assert.doesNotMatch(demo,/com\.monedamundial\.app:/);
 assert.equal(read('HostedFinancialLab.jsx'),fs.readFileSync(path.join(root,files[1]),'utf8'));
 assert.equal(read('App.js'),fs.readFileSync(path.join(root,files[2]),'utf8'));
 assert.doesNotMatch(read('HostedFinancialLab.jsx'),/createRecoveryQuarantine|exchangeCodeForSession/);
});
