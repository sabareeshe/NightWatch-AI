import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoveryCycle,observeTarget } from '../../src/workflows/discovery.ts';
const head={analyses:[{key:'analysis',revision:'a'.repeat(40)}]},empty={paging:{total:0,pageIndex:1},issues:[]};
function responses(...items:unknown[]):typeof fetch { return async()=> Response.json(items.shift()); }
test('empty inventory persists a fixture idle receipt and Omega checkpoint',async t=>{
  const root=mkdtempSync(join(tmpdir(),'nw-discovery-')); t.after(()=>rmSync(root,{recursive:true,force:true}));
  const receipt=await discoveryCycle(root,responses(head,empty,head));
  assert.equal(receipt.observation?.outcome,'IDLE'); assert.equal(receipt.repairDispatched,false);
  assert.deepEqual(JSON.parse(readFileSync(join(root,receipt.runId,'receipt.json'),'utf8')),receipt);
  assert.ok(JSON.parse(readFileSync(join(root,receipt.runId,'checkpoint.json'),'utf8')).state);
});
test('stale or incomplete inventory never becomes idle; nonempty inventory requires triage',async()=>{
  await assert.rejects(observeTarget(responses(head,empty,{analyses:[]})));
  await assert.rejects(observeTarget(responses(head,{paging:{total:1,pageIndex:1},issues:[]})));
  assert.equal((await observeTarget(responses(head,{paging:{total:1,pageIndex:1},issues:[{}]},head))).outcome,'REQUIRES_TRIAGE');
});
