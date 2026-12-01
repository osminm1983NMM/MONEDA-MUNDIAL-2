'use strict';
// Construct a disposable schema with exact captured catalog contracts for the release gate.
// Private supporting tables remain minimal. No hosted connections or customer rows.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function pinned(file,hash){
 const b=fs.readFileSync(path.join(root,file));
 assert.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),hash,file);
 return b.toString('utf8');
}
const prior=pinned('tests/demo-all-security-integrated-fixture.sql','b43a925f4af9095c91bcdddd663417e6b58f5d00');
const meta=JSON.parse(pinned('proposals/demo-composed-catalog-fixture-20261130.json','ecb141bfa0c19c7725afaa84370f26de4bfe3cb8'));
const original=JSON.parse(pinned('proposals/demo-composed-original-rpc-20261130.json','ca2ee35177a866104d2f64b6255301397a54004c'));
const end=prior.indexOf('-- PROPOSAL ONLY: session guard');
assert.ok(end>0);
let setup=prior.slice(0,end).replace("'mwd_joint_session_fixture'","'mwd_composed_release_fixture'").replace("'MWD_DISPOSABLE_ALL_SECURITY_20261130'","'MWD_DISPOSABLE_COMPOSED_RELEASE_20261130'");
setup=setup.split('\n').filter(l=>!(/^(CREATE TABLE|ALTER TABLE|GRANT|CREATE POLICY)\b/.test(l)&&l.includes('public.mwd_'))).join('\n');
const ident=x=>{assert.match(x,/^[a-z_][a-z0-9_]*$/);return '"'+x+'"';};
assert.equal(meta.relations.length,6);
for(const t of meta.relations){
 assert.equal(t.owner,'postgres');assert.equal(t.relrowsecurity,true);assert.equal(t.relforcerowsecurity,false);
 const name='public.'+ident(t.relname);
 const columns=t.columns.map(c=>ident(c.name)+' '+c.type+(c.default?' DEFAULT '+c.default:'')+(c.notnull?' NOT NULL':''));
 // Only constraints needed to exercise this fixture. Not a full hosted schema.
 const pk={mwd_admin_roles:'user_id',mwd_merchants:'owner_user_id',mwd_operations:'id',mwd_payment_requests:'id',mwd_profiles:'user_id',mwd_wallets:'user_id'}[t.relname];
 columns.push('PRIMARY KEY('+ident(pk)+')');
 if(t.relname==='mwd_operations')columns.push('UNIQUE(actor_id,request_id)');
 if(t.relname==='mwd_wallets')columns.push('UNIQUE(account_code)','CHECK(reserved_cents>=0 AND reserved_cents<=balance_cents)');
 setup+='\nCREATE TABLE '+name+'('+columns.join(',')+');\nALTER TABLE '+name+' ENABLE ROW LEVEL SECURITY;\nREVOKE ALL ON '+name+' FROM PUBLIC,anon,authenticated,service_role;\nGRANT ALL ON '+name+' TO service_role;\nGRANT SELECT'+(t.acl.includes('authenticated=ar/')?',INSERT':'')+' ON '+name+' TO authenticated;\n';
 for(const c of t.columns)if(c.acl){assert.equal(c.acl,'{authenticated=w/postgres}');setup+='GRANT UPDATE('+ident(c.name)+') ON '+name+' TO authenticated;\n';}
 for(const p of t.policies){
  assert.deepEqual(p.roles,['authenticated']);assert.equal(p.permissive,true);
  const cmd={r:'SELECT',a:'INSERT',w:'UPDATE'}[p.cmd];assert.ok(cmd);
  setup+='CREATE POLICY '+ident(p.name)+' ON '+name+' FOR '+cmd+' TO authenticated'+(p.using?' USING ('+p.using+')':'')+(p.check?' WITH CHECK ('+p.check+')':'')+';\n';
 }
}
assert.equal(original.functions.length,21);assert.equal(meta.dependencies.length,4);
const deps=meta.dependencies.slice().sort((a,b)=>Number(!a.name.includes('has_live_reservation'))-Number(!b.name.includes('has_live_reservation')));
for(const f of deps){
 setup+=f.definition.trim()+';\n';
 const signature=f.name==='public.mwd_transfer_demo'?'public.mwd_transfer_demo(text,bigint,uuid)':f.name+'()';
 setup+='REVOKE ALL ON FUNCTION '+signature+' FROM PUBLIC,anon,authenticated,service_role;\n';
 if(f.name.startsWith('public.'))setup+='GRANT EXECUTE ON FUNCTION '+signature+' TO authenticated,service_role;\n';
}
for(const f of original.functions){
 setup+=f.definition.trim()+';\nREVOKE ALL ON FUNCTION '+f.signature+' FROM PUBLIC,anon,authenticated,service_role;\nGRANT EXECUTE ON FUNCTION '+f.signature+' TO authenticated,service_role;\n';
}
setup+= [
"INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');",
"INSERT INTO auth.sessions(id,user_id) SELECT id,id FROM auth.users;",
"INSERT INTO public.mwd_wallets(user_id,account_code,balance_cents) SELECT id,'MWD-'||right(id::text,12),1000 FROM auth.users;",
"INSERT INTO public.mwd_admin_roles(user_id,role) VALUES ('00000000-0000-4000-8000-000000000001','owner');",
"INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status) VALUES ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',100,'paid');",
"INSERT INTO mwd_finance_private.demo_fee_routes(origin_country,destination_country,real_payments_enabled) VALUES ('US','HN',false);"
].join('\n')+'\n';
process.stdout.write(setup);
