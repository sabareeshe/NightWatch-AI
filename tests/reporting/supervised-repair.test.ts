import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {liveAdmission,scout} from '../../src/workflows/crew.ts';
import {repairAttempt,worker} from '../../src/workflows/repair-dispatch.ts';
import {target} from '../../src/workflows/run-record.ts';

// Historical identity: baseline analysis 606c0c6c-7b77-476b-bc07-cd58311650bc (PROGRESS.md).
// HTTP envelopes, effort/severity and all worker/Guardian outcomes below are fixtures, not live evidence.
const issue=()=>Response.json({paging:{total:1},issues:[{key:target.issue,component:'sabareeshe_nightwatch-toggly-target:'+target.path,rule:'typescript:S8786',type:'CODE_SMELL',severity:'MINOR',effort:'5min'}]});
const historical=async()=>liveAdmission(async u=>String(u).includes('github.com')?Response.json({sha:target.base}):issue());
const setup=(t:any)=>{const root=mkdtempSync(join(tmpdir(),'nw-repair-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return root;};
test('502 retries are exponential and bounded; other HTTP failures are not retried',async()=>{
 for(const terminal of [200,502,403]){const delays:number[]=[];let n=0;
 const run=scout(async()=>{n++;return terminal===403?new Response(null,{status:403}):n<3||terminal===502?new Response(null,{status:502}):issue();},async ms=>{delays.push(ms);});
 if(terminal===200)assert.equal((await run).queued[0].key,target.issue);else await assert.rejects(run,terminal===502?/502 after 3/:/unavailable/);
 assert.deepEqual(delays,terminal===403?[]:[250,500]);assert.equal(n,terminal===403?1:3);
 }
});
test('historical assignment exercises dispatch, Guardian, passport and idempotent replay without live credentials',async t=>{
 const root=setup(t);let count=0;const h='1'.repeat(64);
 const effects={ready:()=>true,execute:()=>{count++;return {steps:2,receipt:h};},verify:()=>({candidate:h,cases:12,receipt:h})};
 const result=await repairAttempt('fixture',historical,root,effects,true);assert.equal(result.status,'fixture verified');assert.equal(result.evidence,'historical fixture');assert.equal(result.pr,null);
 assert.deepEqual(await repairAttempt('fixture',historical,root,effects,true),result);
 assert.equal((await repairAttempt('other',historical,root,effects,true)).reason,'assignment_reserved');assert.equal(count,1);
 assert.equal((await repairAttempt('real-worker',historical,root,worker,true)).reason,'historical evidence cannot authorize dispatch');
});
test('ambiguous dispatch and failed verification are never promoted',async t=>{
 for(const stage of ['dispatch','verify']){const root=setup(t),h='0'.repeat(64);const r=await repairAttempt('fixture',historical,root,{ready:()=>true,execute:()=>{if(stage==='dispatch')throw Error('PRIVATE');return {steps:1,receipt:h};},verify:()=>{throw Error('PRIVATE');}},true);assert.equal(r.status,stage==='dispatch'?'quarantined':'blocked');assert.equal(r.candidateFileSha256,null);assert.ok(!JSON.stringify(r).includes('PRIVATE'));}
});
test('Windows controller pins the exact Omega/Tirion supervisor bytes',()=>{
 const base=new URL('../../scripts/fencing/',import.meta.url);const pin=createHash('sha256').update(readFileSync(new URL('toggly-s8786-repair.ts',base))).digest('hex').toUpperCase();assert.ok(readFileSync(new URL('WindowsJobFixture.cs',base),'utf8').includes('const string RepairDigest = "'+pin+'"'));
});
