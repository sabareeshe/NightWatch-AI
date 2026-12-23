import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { newProbeDirectory, readProbeEvidence, runProbe } from '../../src/integrations/omega/supervision.ts';

test('external leaf fails, times out, then succeeds in a fresh supervisor; each outcome reopens from disk', async t => {
  const dir = await newProbeDirectory();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = process.env.NIGHTWATCH_SMOKE_CANARY;
  process.env.NIGHTWATCH_SMOKE_CANARY = 'synthetic-not-a-credential';
  t.after(() => { if (before === undefined) delete process.env.NIGHTWATCH_SMOKE_CANARY; else process.env.NIGHTWATCH_SMOKE_CANARY = before; });

  const ids = new Set<string>();
  for (const [mode, expected] of [['fail', 'failed'], ['timeout', 'timed_out'], ['cancel', 'cancelled'], ['ok', 'succeeded']] as const) {
    const session = await runProbe(dir, mode);
    assert.ok(session.result);
    assert.equal(session.status, expected);
    const { pid, input } = JSON.parse(session.result.stdout);
    assert.equal(input, 'accepted');
    assert.ok(Number.isInteger(pid) && pid > 0 && pid !== process.pid);
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, 'direct child is no longer running');
    assert.equal(session.result.timedOut, mode === 'timeout');
    assert.equal(session.result.cancelled, mode === 'cancel');
    if (mode === 'cancel') assert.ok(session.cancelRequestedAt);
    if (mode === 'ok' || mode === 'fail') assert.equal(session.result.exitCode, mode === 'fail' ? 7 : 0);
    ids.add(session.id);
    const replays = await readProbeEvidence(dir);
    assert.deepEqual(new Set(replays.map(r => r.sessionId)), ids);
    const replay = replays.find(r => r.sessionId === session.id)!;
    assert.equal(replay.protocol, 'omega-subagent-session-replay/v0');
    assert.equal(replay.status, expected);
    assert.equal(JSON.parse(replay.transcript.stdoutPreview).pid, pid);
  }
  assert.equal(ids.size, 4);
  // This reader has no supervisor or in-memory session from the producer process.
  const adapter = new URL('../../src/integrations/omega/supervision.ts', import.meta.url).href;
  const reader = `const { readProbeEvidence } = await import(process.argv[1]);
    console.log(JSON.stringify((await readProbeEvidence(process.argv[2])).map(r => [r.sessionId, r.status])));`;
  const stored = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', reader, adapter, dir],
    { encoding: 'utf8', timeout: 30000 }));
  assert.deepEqual(new Set(stored.map(([id]: [string, string]) => id)), ids);
  assert.deepEqual(stored.map(([, status]: [string, string]) => status).sort(), ['cancelled', 'failed', 'succeeded', 'timed_out']);
  assert.deepEqual(await readdir(join(dir, 'worker')), []);
});
