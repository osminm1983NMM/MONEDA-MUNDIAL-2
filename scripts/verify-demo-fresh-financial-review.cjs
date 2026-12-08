'use strict';
// Offline review integrity only. Never connects to a database, runs SQL, or generates a migration.
// Compare against fixed reviewed Git blob identifiers; a successful check does not approve deployment.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=fs.realpathSync(path.join(__dirname,'..'));
const reviewedRevision='802e1de1912805c20fea10c7b8efbf52b02f6083';
const pinned=[
  {
    "path": "docs/proposals/demo-receipt-hosted-review-only-20261208.sql",
    "gitBlobSha": "c3ae3d44aff6f69b73c4c7be7085204815b5de89"
  },
  {
    "path": "docs/proposals/demo-fresh-session-review-only-20261208.sql",
    "gitBlobSha": "b693292e0826b7c94e75d3ba49f099c6344d0b5f"
  },
  {
    "path": "docs/proposals/demo-fresh-transfer-review-only-20261208.sql",
    "gitBlobSha": "de7b66a736db75ad48d6950643283614c06cbe9d"
  },
  {
    "path": "docs/proposals/demo-fresh-contribution-review-only-20261208.sql",
    "gitBlobSha": "a7b079fd071cd79f6ce3de66ec2bae4f439685f1"
  },
  {
    "path": "docs/proposals/demo-fresh-quote-review-only-20261208.sql",
    "gitBlobSha": "c04e7fe9ba40d2ceb9fb0cc6f180c61a1abaaee5"
  },
  {
    "path": "docs/proposals/demo-fresh-conversion-review-only-20261208.sql",
    "gitBlobSha": "bb75c878ccaec835b10d2c710361539607a51a71"
  },
  {
    "path": "docs/proposals/demo-fresh-merchant-payment-review-only-20261208.sql",
    "gitBlobSha": "8aadc2246c743dd5550ff9f23a1e985321641fce"
  },
  {
    "path": "docs/proposals/demo-fresh-history-review-only-20261208.sql",
    "gitBlobSha": "f9979d34a0f6490b903c9f8a5eec9dfc896569e2"
  }
];
function verify(){
 const manifestPath=path.join(root,'docs/verification/demo-fresh-financial-review-manifest-20261208.json');
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 if(manifest.version!==1||manifest.sourceRevision!==reviewedRevision||!Array.isArray(manifest.components)||manifest.components.length!==7)throw Error('REVIEW_MANIFEST_MISMATCH');
 const listed=[manifest.prerequisite,...manifest.components];
 for(let i=0;i<pinned.length;i++){
  const expected=pinned[i];
  if(listed[i]?.path!==expected.path||listed[i]?.gitBlobSha!==expected.gitBlobSha)throw Error('REVIEW_MANIFEST_MISMATCH');
  const file=path.join(root,expected.path);
  if(fs.realpathSync(file)!==file||!fs.lstatSync(file).isFile())throw Error('REVIEW_FILE_NOT_REGULAR');
  const bytes=fs.readFileSync(file);
  const hash=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(hash!==expected.gitBlobSha)throw Error('REVIEW_BLOB_MISMATCH');
  const sql=bytes.toString('utf8');
  if(!/RAISE EXCEPTION 'MWD_[A-Z_]*(REVIEW_ONLY|NOT_APPROVED)'/.test(sql)||!sql.trim().endsWith('ROLLBACK;'))throw Error('REVIEW_SAFEGUARD_MISSING');
 }
 return pinned.length;
}
if(require.main===module){
 try{const count=verify();console.log('PASS: '+count+' exact review files. No execution or release approval.');}
 catch{console.error('BLOCK: review identity or safeguards mismatch. No SQL executed.');process.exitCode=1;}
}
module.exports={verify};
