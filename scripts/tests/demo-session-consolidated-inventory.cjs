'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const groups=[
  {
    "key": "merchant",
    "db": "mwd_cancel_fixture",
    "file": "demo-merchant-cancel-session-fixture.sql",
    "proposal": "demo-merchant-cancel-session-rehearsal.sql",
    "sha": "0ae7fc20a7af311f08b4ee2bdcfce499ae3ced95",
    "count": 1,
    "fixtureSha": "d11a7e81c41c5ae7cd925b73b4ebb728cdb178f6"
  },
  {
    "key": "recovery",
    "db": "mwd_recovery_fixture",
    "file": "demo-recovery-session-fixture.sql",
    "proposal": "demo-recovery-session-rehearsal.sql",
    "sha": "6a9bc3a444c261f1c17d7538dc29a2800ec91deb",
    "count": 4,
    "fixtureSha": "8b548a4464b72ff11cc8ae4de4ae5a237e31642c"
  },
  {
    "key": "pickup",
    "db": "mwd_pickup_fixture",
    "file": "demo-pickup-live-session-fixture.sql",
    "proposal": "demo-pickup-live-session-rehearsal.sql",
    "sha": "d67ce76452e8018b48c72ea5f8e7d2bce2e2e11f",
    "count": 3,
    "fixtureSha": "d693c3ee865617a0f6ff93de8a1d8a601d84ca6d"
  },
  {
    "key": "reads",
    "db": "mwd_reads_fixture",
    "file": "demo-final-session-reads-fixture.sql",
    "proposal": "demo-final-session-reads-rehearsal.sql",
    "sha": "11837aa4e7d5304c606f513eae4b09aa2de1a263",
    "count": 5,
    "fixtureSha": "b22ec0007af4f1212905b263a20c17965bbe4cde"
  }
];
function readPinned(file,expected){
 const bytes=fs.readFileSync(path.join(root,file));
 const sha=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(sha,expected,'unreviewed change: '+file);
 return bytes.toString('utf8');
}
readPinned('scripts/proposals/demo-reservation-session-guard.sql','ff07c195262d816e874252f0035acd131bda0f97');
const seen=new Set();
for(const g of groups){
 const text=readPinned('scripts/proposals/'+g.proposal,g.sha);
 const fixture=readPinned('scripts/tests/'+g.file,g.fixtureSha);
 assert.ok(text.includes("current_database()<>'"+g.db+"'")&&text.includes('DISPOSABLE_FIXTURE_REQUIRED'));
 assert.ok(fixture.includes(g.proposal));
 const names=[...text.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z0-9_]+)\(/gm)].map(m=>m[1]);
 assert.equal(names.length,g.count);
 for(const name of names){assert.ok(!seen.has(name),'duplicate '+name);seen.add(name);}
 assert.equal((text.match(/NOT mwd_pickup_private\.has_live_reservation_session_v1\(\)/gi)||[]).length,g.count);
}
assert.equal(seen.size,13);
console.log('PASS: 13 unique RPCs, 4 exact isolated proposals and fixtures, shared guard pinned');
