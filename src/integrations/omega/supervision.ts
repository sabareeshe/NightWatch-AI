// Cookbook 52, library path only. No configurable executable, script, env or task.
import { mkdtemp, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileSubagentSessionStore, LocalSandbox, SubagentSupervisor,
  createShellSubagentProfile, createSubagentSessionReplay } from '@future-agi/omega-core';

export type Probe = 'ok' | 'fail' | 'timeout' | 'cancel';
const task = 'inspect synthetic input';
// Constant argv source (not assembled from task text). This leaf reads only stdin;
// the fallback timer also bounds its lifetime if its supervisor disappears.
const worker = `
let input = ''; for await (const chunk of process.stdin) input += chunk;
if (input.trim() !== 'inspect synthetic input' || process.env.NIGHTWATCH_SMOKE_CANARY !== undefined) process.exit(70);
console.log(JSON.stringify({ pid: process.pid, input: 'accepted' }));
if (process.argv[1] === 'fail') process.exitCode = 7;
if (['cancel', 'timeout'].includes(process.argv[1])) setTimeout(() => process.exit(71), 15000);
`;

export async function newProbeDirectory() {
  const dir = await mkdtemp(join(tmpdir(), 'nightwatch-supervision-'));
  await mkdir(join(dir, 'worker'));
  return dir;
}

// dir must be supervisor-owned and private, created by newProbeDirectory().
export async function runProbe(dir: string, mode: Probe, signal?: AbortSignal) {
  if (!['ok', 'fail', 'timeout', 'cancel'].includes(mode)) throw new Error('Unknown probe mode');
  const sandbox = new LocalSandbox({ mode: 'local', root: join(dir, 'worker'), inheritEnv: false, maxOutputBytes: 2048 });
  const store = new FileSubagentSessionStore(join(dir, 'sessions.json'));
  const supervisor = new SubagentSupervisor({ store });
  try {
    const profile = createShellSubagentProfile({ id: 'nightwatch-readonly-probe', name: 'Synthetic stdin inspector',
      command: process.execPath, args: ['--permission', '--input-type=module', '--eval', worker, mode],
      timeoutMs: mode === 'timeout' ? 2500 : 5000 });
    const ready = Promise.withResolvers<void>();
    const started = await supervisor.start({ task, profile, sandbox, signal, parent: { agentId: 'nightwatch-smoke' },
      ...(mode === 'cancel' ? { onStdoutChunk: () => ready.resolve() } : {}) });
    const completion = supervisor.wait(started.id);
    if (mode === 'cancel' && await Promise.race([ready.promise.then(() => true), completion.then(() => false)])) {
      await supervisor.cancel(started.id, 'read-only probe stopped after readiness');
    }
    const terminal = await completion;
    if (!terminal?.result) throw new Error(`Probe did not produce execution evidence (${terminal?.status ?? 'missing'})`);
    return terminal;
  } finally {
    supervisor.dispose();
    await sandbox.dispose();
  }
}

// Inspection is read-only; it never spawns or retries a worker.
export async function readProbeEvidence(dir: string) {
  const records = await new FileSubagentSessionStore(join(dir, 'sessions.json')).list();
  return records.map(record => createSubagentSessionReplay(record));
}

if (import.meta.main) {
  const dir = await newProbeDirectory();
  console.log('Disposable evidence directory:', dir);
  for (const [mode, expected] of [['fail', 'failed'], ['timeout', 'timed_out'], ['cancel', 'cancelled'], ['ok', 'succeeded']] as const) {
    const session = await runProbe(dir, mode);
    const replay = (await readProbeEvidence(dir)).find(record => record.sessionId === session.id);
    console.log(session.id, replay?.status);
    if (replay?.status !== expected) throw new Error(`Unexpected ${mode} outcome`);
  }
}
