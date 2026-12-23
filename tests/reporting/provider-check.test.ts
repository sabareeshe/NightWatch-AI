import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkProvider} from '../../src/workflows/provider-check.ts';
import {submissionSummary} from '../../src/reporting/export.ts';

test('only selected provider uses fixture key; outputs and public artifact omit it', async t => {
  const root = mkdtempSync(join(tmpdir(), 'nw-provider-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const file = pathToFileURL(join(root, '.env.local'));
  const dummy = 'dummy-only-nightwatch-test';
  const failed = async () => {throw Error(dummy);};
  assert.equal(await checkProvider('other', file, failed), 'Nemotron not selected');
  await assert.rejects(checkProvider('nemotron', file, failed), {message:'NVIDIA_API_KEY is not configured'});
  writeFileSync(file, 'NVIDIA_API_KEY=' + dummy);
  const result = await checkProvider('nemotron', file, async (url, opts) => {
    assert.equal(url, 'https://integrate.api.nvidia.com/v1/models');
    assert.equal(new Headers(opts?.headers).get('Authorization'), 'Bearer ' + dummy);
    assert.equal(opts?.redirect, 'error');
    return new Response(dummy);
  });
  assert.equal(result, 'NVIDIA model catalog reachable');
  await assert.rejects(checkProvider('nemotron', file, failed), {message:'NVIDIA provider check failed'});
  assert.notEqual(process.env.NVIDIA_API_KEY, dummy);
  assert.doesNotMatch(JSON.stringify(submissionSummary()), /dummy-only-nightwatch-test|\.env\.local/);
});
