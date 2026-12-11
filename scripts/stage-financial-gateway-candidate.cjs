'use strict';
// Stage only in a disposable CI checkout; does not build, sign or install.
// This candidate intentionally has no gateway origin or publishable key.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const scheme='com.monedamundial.financialcandidate';
const pins=Object.freeze({
 'app.json':'ca7d5498f8e7831f4553074f6a8683d57881fb9c',
 'package.json':'193b7c5061c6dbf923093335a473dd6bc5159258',
 'package-lock.json':'62a2024a1937be6243c710814c0b965813f594d7',
 'financial-sandbox/mobile/customer-gateway-candidate-entry.jsx':'221bbf6df16fa3ac4ebe1c56a4d12a6e6f5dac5b',
 'financial-sandbox/mobile/customer-lab-auth-adapter.cjs':'144150da650beb63e64ce785be30db17ff6ed31b',
 'financial-sandbox/mobile/customer-gateway-auth-screen.js':'0555b8bba2419d96d51bfee4ce6e9ec17ae8b3bf',
 'financial-sandbox/mobile/customer-gateway-screen.js':'6521b4044ffc30c718087cfc8bd8563d3fc6557f',
 'financial-sandbox/mobile/customer-gateway-host.cjs':'c327bbac03ceb94f41a7e40f57ac50d199083a0b',
 'financial-sandbox/mobile/digital-coin-portfolio-panel.js':'255b71c3ed20fa21d10c464e0ef7a52023646215',
 'financial-sandbox/mobile/remittance-status-panel.js':'87ef44d9e2e9e80b71787ed1c959b125e7d85a3d',
 'financial-sandbox/digital-coin-portfolio-client.cjs':'46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1',
 'financial-sandbox/digital-coin-portfolio-contract.cjs':'386bd94d9405a8d6eeffb5375e23924b8ba48ad4',
 'financial-sandbox/order-status-contract.cjs':'266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7',
 'financial-sandbox/order-status-presentation.cjs':'61c98dbebe835487f01e87559f3316a6531cc492',
 'scripts/proposals/customer-lab-client.manual.cjs':'32fc6b378ad4f7708519708505e6a5566521431f',
 'scripts/proposals/customer-navigation-contract.manual.cjs':'5e309b26d4ca8a99c0dab753da064f8a53565c1b'
});
function stage(root,revision){
 if(!/^[0-9a-f]{40}$/.test(revision??''))throw Error('INVALID_BUILD_REVISION');
 const target=p=>path.join(root,p);
 for(const [p,expected] of Object.entries(pins)){
  const bytes=fs.readFileSync(target(p));
  const actual=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(actual!==expected)throw Error('SOURCE_DRIFT: '+p);
 }
 if(['android','ios','DemoApp.jsx','HostedFinancialLab.jsx'].some(p=>fs.existsSync(target(p))))throw Error('DISPOSABLE_UNSTAGED_CHECKOUT_REQUIRED');
 const entry=fs.readFileSync(target('financial-sandbox/mobile/customer-gateway-candidate-entry.jsx'),'utf8');
 if(!entry.includes('const approvedGatewayOrigin=null;')||!entry.includes('const publishableKey=null;')||!entry.includes('SIN DINERO REAL'))throw Error('CANDIDATE_MUST_REMAIN_DISABLED');
 const lock=JSON.parse(fs.readFileSync(target('package-lock.json'),'utf8'));
 if(lock.packages['node_modules/@supabase/supabase-js']?.version!=='2.119.2'||lock.packages['node_modules/@supabase/auth-js']?.version!=='2.119.2')throw Error('SDK_DRIFT');
 const expo={name:'Moneda Mundial Candidata Financiera',slug:'moneda-mundial-financial-candidate',scheme,version:'2.0.0',orientation:'portrait',userInterfaceStyle:'automatic',android:{package:scheme,allowBackup:false,blockedPermissions:['android.permission.SYSTEM_ALERT_WINDOW','android.permission.READ_EXTERNAL_STORAGE','android.permission.WRITE_EXTERNAL_STORAGE']},extra:{buildRevision:revision,candidateMode:'disabled'}};
 fs.writeFileSync(target('App.js'),entry);
 fs.writeFileSync(target('app.json'),JSON.stringify({expo},null,2)+'\n');
}
module.exports={stage,scheme};
if(require.main===module){
 if(process.env.CI!=='true'||process.argv.length!==3||process.argv[2]!=='--disposable-disabled-candidate')throw Error('DISPOSABLE_CI_CHECKOUT_REQUIRED');
 const {execFileSync}=require('node:child_process');
 const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
 if(git(['status','--porcelain']))throw Error('CLEAN_CHECKOUT_REQUIRED');
 const revision=git(['rev-parse','HEAD']);
 if(process.env.GITHUB_SHA!==revision)throw Error('CI_REVISION_MISMATCH');
 stage(process.cwd(),revision);
}
