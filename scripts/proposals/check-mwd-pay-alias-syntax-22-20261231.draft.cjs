'use strict';
// INACTIVE, separate owner approval required. 22 synthetic local cases; no
// network, installation, balances, connection, APK, application UI or Supabase.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const AUTH='MWD_PAY_ALIAS_SYNTAX_22_AUTHORIZED';
const root=path.resolve(__dirname,'../..');
const PINS=Object.freeze({
  'pay/recipientInput.js':'dc02d5ce959b3ba03efd8b206089d5ae4ca67e7a',
  'pay/transferIntent.js':'b7e20cfd3865c89ec0cf6626524e70d1c1b795ba',
  'demo-data-boundary.js':'33da263b5ef9154675bf3ca6f9ebbede3b31c717'
});
function demand(ok,msg){if(!ok)throw Error(msg);}
function checkIsolation(){
 const parent=process.env.MWD_PARENT_NET||'';
 demand(/^net:\[\d+\]$/.test(parent)&&fs.readlinkSync('/proc/self/ns/net')!==parent,'Independent network namespace required');
 const interfaces=fs.readFileSync('/proc/net/dev','utf8').split('\n').slice(2).filter(x=>x.trim()).map(x=>x.split(':')[0].trim());
 demand(interfaces.length===1&&interfaces[0]==='lo','External interface visible');
 for(const row of fs.readFileSync('/proc/net/route','utf8').split('\n').slice(1).filter(x=>x.trim()))demand(row.split(/\s+/)[0]==='lo','External route');
 for(const row of fs.readFileSync('/proc/net/ipv6_route','utf8').split('\n').filter(x=>x.trim()))demand(row.trim().split(/\s+/).at(-1)==='lo','External IPv6 route');
 for(const fd of fs.readdirSync('/proc/self/fd')){let dest;try{dest=fs.readlinkSync('/proc/self/fd/'+fd);}catch(e){if(e.code==='ENOENT')continue;throw e;}demand(!dest.startsWith('socket:'),'Inherited socket');}
}
function source(rel,expected){
 const file=path.resolve(root,rel);
 demand(file.startsWith(root+path.sep)&&fs.lstatSync(file).isFile()&&fs.realpathSync(file)===file,'Unreviewed path');
 const b=fs.readFileSync(file),sha=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 demand(sha===expected,'Source revision mismatch: '+rel);return b.toString('utf8');
}
async function main(){
 demand(process.argv.length===3&&process.argv[2]===AUTH,'Separate owner approval required');
 demand(typeof vm.SourceTextModule==='function','VM modules required');checkIsolation();
 const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 const modules=new Map(Object.entries(PINS).map(([rel,sha])=>[rel,new vm.SourceTextModule(source(rel,sha),{
   context:ctx,identifier:rel,importModuleDynamically(){throw Error('Dynamic import forbidden');}
 })]));
 const linker=(specifier,ref)=>{
   demand(specifier.startsWith('./')||specifier.startsWith('../'),'External import forbidden');
   let rel=path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),specifier));
   if(!path.posix.extname(rel))rel+='.js';
   demand(modules.has(rel),'Unpinned import');return modules.get(rel);
 };
 for(const m of modules.values())if(m.status==='unlinked')await m.link(linker);
 for(const m of modules.values())if(m.status==='linked')await m.evaluate({timeout:1000});
 ctx.normalize=modules.get('pay/recipientInput.js').namespace.normalizeRecipient;
 ctx.intent=modules.get('pay/transferIntent.js').namespace.buildTransferIntent;
 const report=new vm.Script(`
   const cases=[];
   const check=(name,fn)=>{try{cases.push({name,ok:fn()===true});}catch{cases.push({name,ok:false});}};
   const canonical='+12025550147';
   const valid=[
     ['compact national','2025550147'],['canonical E.164',canonical],
     ['hyphen grouped','202-555-0147'],['dot grouped','202.555.0147'],
     ['space grouped','202 555 0147'],['balanced parentheses','(202) 555-0147'],
     ['country and parentheses','+1 (202) 555-0147'],['country and hyphen','+1-202-555-0147']
   ];
   for(const [name,input] of valid)check(name,()=>normalize('phone',input)===canonical);
   const bad=[
     ['nested parentheses','((202))555-0147'],['duplicate delimiter','202--555-0147'],
     ['mixed national delimiters','202.555-0147'],['double internal space','202  555 0147'],
     ['unmatched parentheses','202)555-0147'],['double prefix space','+1  2025550147'],
     ['invalid area code','102-555-0147'],['invalid exchange','202-155-0147'],
     ['control character','2025550147\\n'],['extension rejected','202-555-0147 x1']
   ];
   for(const [name,input] of bad)check(name,()=>normalize('phone',input)===null);
   check('email domain normalization unchanged',()=>normalize('email','Demo@Example.INVALID')==='Demo@example.invalid');
   check('invalid email unchanged',()=>normalize('email','demo@@example.invalid')===null);
   const data={kind:'phone',recipient:'(202) 555-0147',amount:'40.00',requestId:'10000000-0000-4000-8000-000000000011'};
   check('valid fictional intent is canonical and non-executable',()=>{const d=intent(data);return d!==null&&d.alias===canonical&&d.amountCents===4000&&d.mode==='DEMO'&&d.recipientVerified===false&&d.submitted===false&&d.executable===false&&d.realMoney===false;});
   check('malformed alias never creates an intent',()=>intent({...data,recipient:'((202))555-0147'})===null);
   JSON.stringify(cases);
 `).runInContext(ctx,{timeout:1000});
 const cases=JSON.parse(report);demand(cases.length===22,'Case count changed');
 for(const [i,c] of cases.entries())console.log((c.ok?'PASS ':'FAIL ')+String(i+1).padStart(2,'0')+': '+c.name);
 checkIsolation();demand(cases.every(c=>c.ok===true),'Synthetic cases failed');
 console.log('MWD_PAY_ALIAS_SYNTAX_22_OK: 22/22 synthetic local cases; no real transaction or verified recipient');
}
main().catch(e=>{console.error('MWD_PAY_ALIAS_SYNTAX_BLOCKED: '+String(e.message).slice(0,150));process.exitCode=2;});
