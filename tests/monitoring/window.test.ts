import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {observeWindow} from '../../src/monitoring/window.ts';
test('bounded observation records actual triage and refuses to overwrite the run',async t=>{
 const parent=mkdtempSync(join(tmpdir(),'nw-window-'));t.after(()=>rmSync(parent,{recursive:true,force:true}));const root=join(parent,'shift'),signal=new AbortController().signal;
 const fixture:typeof fetch=async url=>Response.json(String(url).includes('issues/search')?{paging:{total:1,pageIndex:1},issues:[{}]}:{analyses:[{key:'analysis',revision:'a'.repeat(40)}]});
 await assert.rejects(observeWindow(root,21601,60,signal,fixture),/bounds/);const report=await observeWindow(root,10,1,signal,fixture);assert.equal(report.status,'requires_triage');assert.equal(report.modelBudget,0);assert.equal(report.mode,'fixture');assert.equal(report.observations.length,1);assert.deepEqual(JSON.parse(readFileSync(join(root,'window.json'),'utf8')),report);await assert.rejects(observeWindow(root,1,1,signal,fixture),{code:'EEXIST'});
});
