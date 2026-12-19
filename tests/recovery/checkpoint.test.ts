import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkpointFixture } from '../../src/integrations/omega/checkpoint-fixture.ts';

const entry = new URL('../../src/integrations/omega/checkpoint-fixture.ts', import.meta.url);

test('Omega resumes after abrupt child termination without repeating checkpointed effects', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'omega-crash-'));
  const child = fork(entry, ['--interruptible', dir], { execArgv: [], silent: true });
  const exit = once(child, 'exit');
  let diagnostics = '';
  child.stderr!.on('data', data => { diagnostics += data; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exit;
    rmSync(dir, { recursive: true, force: true });
  });
  const ready = await Promise.race([
    once(child, 'message', { signal: AbortSignal.timeout(30_000) }).then(([message]) => message),
    exit.then(() => { throw Error(`Child exited before booking: ${diagnostics}`); }),
  ]);
  assert.equal(ready, 'booking-started');
  assert.ok(child.kill('SIGKILL'));
  const [code, signal] = await exit;
  assert.ok(signal === 'SIGKILL' || (typeof code === 'number' && code !== 0));

  const fresh = checkpointFixture(dir);
  assert.deepEqual(fresh.read().nextNodeIds, ['book']);
  const resumed = await fresh.resume();
  assert.equal(resumed.status, 'succeeded');
  const calls = readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(calls, [['charge', 'fixture-01'], ['book', 'fixture-01'], ['book', 'fixture-01']]);
});
