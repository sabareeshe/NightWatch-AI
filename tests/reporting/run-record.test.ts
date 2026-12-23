import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {blockedRun} from '../../src/workflows/crew.ts';
import {listRuns,target,saveBlocked} from '../../src/workflows/run-record.ts';
test('changed head never reaches assignment; restart reuses the immutable result without network',async t=>{
 const root=mkdtempSync(join(tmpdir(),'nw-record-'));t.after(()=>rmSync(root,{recursive:true,force:true}));let calls=0;
 const transport=async()=>{calls++;return Response.json({sha:'1'.repeat(40)});};
 const r=await blockedRun('once',root,transport);assert.equal(r.reason,'head_changed');assert.deepEqual(await blockedRun('once',root,transport),r);assert.equal(calls,1);assert.deepEqual(listRuns(root),[r]);assert.throws(()=>saveBlocked(root,'once','not_admitted'),/conflict/i);
 writeFileSync(join(root,'runs',r.attemptId+'.json'),JSON.stringify({...r,id:'<script>'}));assert.throws(()=>listRuns(root));
});
test('admitted current issue yields blocked passport, not repair success',async t=>{
 const root=mkdtempSync(join(tmpdir(),'nw-record-'));t.after(()=>rmSync(root,{recursive:true,force:true}));const transport:typeof fetch=async u=>String(u).includes('api.github.com')?Response.json({sha:target.base}):Response.json({paging:{total:1},issues:[{key:target.issue,component:'sabareeshe_nightwatch-toggly-target:'+target.path,rule:'typescript:S8786',type:'CODE_SMELL',severity:'MINOR',effort:'5min'}]});
 const r=await blockedRun('admitted',root,transport);assert.equal(r.reason,'registry_unavailable');assert.equal(r.candidate,null);assert.equal(r.externalEffects,0);
});
