import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRepairResult, repairPatch } from '../../scripts/fencing/toggly-s8786-repair.ts';

const status = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  schema_version:1, outcome:{status:'failed', message:'PRIVATE_TRANSCRIPT'},
  model_steps:0, tools:{calls:0, denials:0}, permissions:{denied:0}, ...overrides,
});

test('parse failed worker aggregate before choosing a bounded failure category', () => {
  assert.deepEqual(classifyRepairResult('failed', {exitCode:1, stdout:status()}), {
    category:'failed-with-aggregate', omegaStatus:'failed', exitCode:1, tirionStatus:'failed', modelSteps:0, toolCalls:0, hint:'none', exitClassification:null, outcomeReason:null,
  });
  assert.equal(classifyRepairResult('failed', {exitCode:1, stdout:status({permissions:{denied:1}})}).category, 'permission-denied');
  assert.equal(classifyRepairResult('failed', {exitCode:1, stdout:status({sandbox_degraded:true})}).category, 'policy-violation');
  assert.equal(classifyRepairResult('failed', {exitCode:1, stdout:status({approval_bypass:true})}).category, 'policy-violation');
  assert.equal(classifyRepairResult('failed', {exitCode:1, timedOut:true, stdout:status()}).category, 'timeout');
  assert.equal(classifyRepairResult('cancelled', {}).category, 'cancelled');
  assert.equal(classifyRepairResult('failed', {exitCode:2}).category, 'cli-usage');
  assert.equal(classifyRepairResult('failed', {exitCode:75}).category, 'provider-unreachable');
  assert.equal(classifyRepairResult(undefined).category, 'no-result');
});

test('diagnostics never include raw worker or provider text', () => {
  const opaque = 'PRIVATE_TRANSCRIPT';
  const summary = classifyRepairResult(opaque, {
    exitCode:99999, stdout:status({outcome:{status:opaque,reason:opaque}, exit_classification:opaque, model_steps:opaque, tools:{calls:100000}}),
    stderr:`${opaque}\nAccess is denied. (os error 5) ${opaque}`,
  });
  assert.deepEqual(summary,{category:'failed-with-aggregate', omegaStatus:'unknown', exitCode:null, tirionStatus:'unknown', modelSteps:null, toolCalls:null, hint:'access-denied',exitClassification:null,outcomeReason:null});
  assert.ok(!JSON.stringify(summary).includes(opaque));
  assert.equal(classifyRepairResult('failed',{exitCode:1,stdout:opaque,stderr:opaque}).category,'exit-without-aggregate');
  assert.equal(classifyRepairResult('failed',{exitCode:1,stdout:'x'.repeat(65537)}).category,'exit-without-aggregate');
  assert.equal(classifyRepairResult('failed',{exitCode:1,stderr:'shell sandbox backend is unavailable'}).hint,'sandbox-unavailable');
  assert.equal(classifyRepairResult('failed',{exitCode:1,stderr:'spawn tirion.exe ENOENT'}).hint,'spawn-error');
});

test('preserves only documented classification and reason labels', () => {
  const summary = classifyRepairResult('failed',{exitCode:1,stdout:status({exit_classification:'incomplete',outcome:{status:'failed',reason:'step_limit'}})});
  assert.equal(summary.exitClassification,'incomplete');
  assert.equal(summary.outcomeReason,'step_limit');
});

test('fixed patch admits one exact search_replace operation and no follow-up command', () => {
  assert.equal(repairPatch.then_run,null);
  assert.equal(repairPatch.operations.length,1);
  const patch = repairPatch.operations[0];
  assert.deepEqual([patch.kind,patch.path,patch.allow_multiple,patch.start_line],['search_replace','src/client/store.ts',false,null]);
  assert.equal(patch.search,`    if (revision && this.hasDefinitionsBody) this.definitionsRevision = revision.replace(/^"+|"+$/g, '');`);
  assert.ok(patch.replace.startsWith('    if (revision && this.hasDefinitionsBody) {\n'));
  assert.ok(patch.replace.includes('this.definitionsRevision = revision.slice(start, end);'));
});
