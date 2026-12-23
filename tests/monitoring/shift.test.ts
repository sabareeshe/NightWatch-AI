import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { monitor } from '../../src/monitoring/shift.ts';

for (const scenario of ['idle', 'triage', 'interrupted', 'failed']) test(scenario, async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'nw-test-')); t.after(() => rmSync(tmp, { recursive:true, force:true }));
  const root = join(tmp, 'shift'), controller = new AbortController(); let calls = 0;
  const fixture: typeof fetch = async url => {
    calls++;
    if (scenario === 'interrupted' && calls === 4) { controller.abort(); throw Error('stop'); }
    if (scenario === 'failed') return new Response('{}', {status:503});
    const n = Number(scenario === 'triage');
    return Response.json(String(url).includes('issues/search') ? { paging:{total:n,pageIndex:1}, issues:n?[{}]:[] } : {analyses:[{key:'analysis',revision:'a'.repeat(40)}]});
  };
  const promise = monitor(root, {fixture, samples:2, intervalMs:1, signal:controller.signal});
  if (scenario === 'failed') await assert.rejects(promise); else await promise;
  const r = JSON.parse(readFileSync(join(root, 'report.json'),'utf8'));
  assert.equal(r.status, ({idle:'sampled_idle',triage:'requires_triage',interrupted:'interrupted',failed:'failed'})[scenario]);
  assert.equal(r.mode,'fixture'); assert.equal(r.scheduler.status,'not_requested');
  assert.equal(r.observations.length, scenario === 'idle' ? 2 : scenario === 'failed' ? 0 : 1);
  for (const {runId,observation} of r.observations) assert.deepEqual(JSON.parse(readFileSync(join(root,'cycles',runId,'receipt.json'),'utf8')).observation,observation);
  await assert.rejects(monitor(root,{fixture}));
  const invalid = join(tmp,'invalid'); await assert.rejects(monitor(invalid,{samples:6,fixture})); assert.equal(existsSync(invalid),false);
});
