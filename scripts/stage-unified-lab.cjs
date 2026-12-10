'use strict';
const fs=require('node:fs'),path=require('node:path');
const scheme='com.monedamundial.unifiedlab';
function stage(root,revision){
 if(typeof revision!=='string'||revision.length!==40||!/^[0-9a-f]{40}$/.test(revision))throw Error('INVALID_BUILD_REVISION');
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const target=p=>path.join(root,p);
 const demo=read('App.js'),config=JSON.parse(read('app.json'));
 const hosted=read('financial-sandbox/mobile/hosted-lab-entry.jsx');
 const entry=read('financial-sandbox/mobile/unified-lab-entry.jsx');
 if(config.expo?.android?.package!=='com.monedamundial.app'||config.expo.scheme!=='com.monedamundial.app')throw Error('UNEXPECTED_BASE_CONFIG');
 if(!demo.includes("const PASSWORD_RESET_REDIRECT = 'com.monedamundial.app://auth/reset-password';")||!demo.includes('  async function requestPasswordReset() {')||!demo.includes("parsed.protocol !== 'com.monedamundial.app:'"))throw Error('UNEXPECTED_DEMO_AUTH');
 if(!hosted.includes('SOLO PRUEBAS')||!entry.includes('SIN DINERO REAL'))throw Error('MISSING_LAB_WARNING');
 // The integrated recovery module is mandatory whenever the DEMO imports it.
 if(demo.includes("from './recovery-quarantine'")){
  const helper=read('recovery-quarantine.js');
  if(!helper.includes('function createRecoveryQuarantine(')||!helper.includes('module.exports = { createRecoveryQuarantine }'))throw Error('INVALID_RECOVERY_HELPER');
  if(!demo.includes('const isFinancialAction =')||!demo.includes('mwd_conversion_reconcile_demo')||!demo.includes('initialLinkReadyRef'))throw Error('INCOMPLETE_INTEGRATED_RECOVERY');
 }
 if(['DemoApp.jsx','HostedFinancialLab.jsx'].some(p=>fs.existsSync(target(p))))throw Error('ALREADY_STAGED');
 // The exact unified LAB recovery redirect was authorized in the DEMO dashboard.
 // Keep the same PKCE flow; never send to the standalone DEMO scheme.
 const start=demo.indexOf('  async function requestPasswordReset() {'),end=demo.indexOf('  async function saveNewPassword() {',start);
 if(end<=start||demo.indexOf('  async function requestPasswordReset() {',start+1)!==-1)throw Error('UNEXPECTED_RECOVERY_BOUNDARY');
 const marker="const BUILD_COMMIT = 'sin verificar';";
 if(demo.split(marker).length!==2)throw Error('UNEXPECTED_BUILD_IDENTITY');
 const request=demo.slice(start,end);
 const send="supabase.auth.resetPasswordForEmail(cleanEmail, {\n        redirectTo: PASSWORD_RESET_REDIRECT,\n      })";
 const oldError="message('Recuperar contraseña', error.message || 'No se pudo enviar el enlace.');";
 if(request.split(send).length!==2||request.split(oldError).length!==2)throw Error('UNEXPECTED_RECOVERY_SEND');
 const safeRequest=request.replace(oldError,"message('Recuperar contraseña', 'No se pudo enviar el enlace. Verifica tu conexión e inténtalo nuevamente.');");
 const isolatedDemo=(demo.slice(0,start)+safeRequest+demo.slice(end)).replaceAll('com.monedamundial.app',scheme).replace(marker,"const BUILD_COMMIT = '"+revision+"';");
 if(isolatedDemo.split('resetPasswordForEmail(').length!==2||!isolatedDemo.includes("const PASSWORD_RESET_REDIRECT = '"+scheme+"://auth/reset-password';")||isolatedDemo.includes('com.monedamundial.app'))throw Error('UNSAFE_RECOVERY_REDIRECT');
 const expo={name:'Moneda Mundial LAB Unificado',slug:'moneda-mundial-unified-lab',scheme,version:config.expo.version,orientation:'portrait',userInterfaceStyle:'automatic',android:{package:scheme,allowBackup:false,blockedPermissions:['android.permission.SYSTEM_ALERT_WINDOW','android.permission.READ_EXTERNAL_STORAGE','android.permission.WRITE_EXTERNAL_STORAGE']},plugins:config.expo.plugins};
 fs.writeFileSync(target('DemoApp.jsx'),isolatedDemo,{flag:'wx'});
 fs.writeFileSync(target('HostedFinancialLab.jsx'),hosted,{flag:'wx'});
 fs.writeFileSync(target('App.js'),entry);
 fs.writeFileSync(target('app.json'),JSON.stringify({expo},null,2)+'\n');
}
module.exports={stage,scheme};
if(require.main===module){
 if(process.env.CI!=='true'||process.argv.length!==3||process.argv[2]!=='--disposable-checkout')throw Error('DISPOSABLE_CI_CHECKOUT_REQUIRED');
 const {execFileSync}=require('node:child_process');
 if(execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim())throw Error('CLEAN_CHECKOUT_REQUIRED');
 const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 if(process.env.GITHUB_SHA!==revision)throw Error('CI_REVISION_MISMATCH');
 stage(process.cwd(),revision);
}
