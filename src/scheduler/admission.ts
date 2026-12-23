// Local, admission-only adaptation of Omega cookbook 41. No worker is launched.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';

// npm's global bin is <prefix> on Windows and <prefix>/bin on Unix.
export function cliRoot(): string | undefined {
  if (process.env.NIGHTWATCH_OMEGA_CLI_ROOT) {
    if (!isAbsolute(process.env.NIGHTWATCH_OMEGA_CLI_ROOT)) throw Error('CLI root must be absolute');
    return process.env.NIGHTWATCH_OMEGA_CLI_ROOT;
  }
  return (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)
    .map(bin => resolve(bin, process.platform === 'win32' ? 'node_modules' : '../lib/node_modules', '@future-agi/omega'))
    .find(root => existsSync(join(root, 'package.json')));
}

export function createJob(dir: string, now = new Date()) {
  const anchor = new Date(now);
  anchor.setUTCHours(2, 0, 0, 0);
  if (anchor > now) anchor.setUTCDate(anchor.getUTCDate() - 1);
  const schedule = { scheduleId: 'nightwatch-nightly', taskId: 'scout', cadence: 'daily', lastRunAt: anchor.toISOString() };
  mkdirSync(dir); // require a new directory; never reset a previous job's cursor
  mkdirSync(join(dir, '.home'));
  writeFileSync(join(dir, 'nightly.schedule.json'), JSON.stringify(schedule));
  writeFileSync(join(dir, 'omega.agent.json'), JSON.stringify({ id: 'nightwatch-scout', name: 'NightWatch admission demo', instructions: 'Echo the scheduled epoch.', model: 'echo' }));
}

function localCli(dir: string, args: string[]) {
  const root = cliRoot();
  if (!root) throw Error('Requires the installed @future-agi/omega 1.5.0 CLI; see docs/SCHEDULER.md');
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (manifest.name !== '@future-agi/omega' || manifest.version !== '1.5.0') throw Error('Expected @future-agi/omega CLI 1.5.0');
  const home = resolve(dir, '.home');
  const env: NodeJS.ProcessEnv = { HOME: home, USERPROFILE: home, TMP: home, TEMP: home, TMPDIR: home, APPDATA: home, LOCALAPPDATA: home, OMEGA_NO_UPDATE_CHECK: '1', OTEL_SDK_DISABLED: 'true' };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  return JSON.parse(execFileSync(process.execPath, [join(root, 'omega-launch.cjs'), ...args, '--run-store', 'runs.sqlite', '--json'], {
    cwd: dir, env, encoding: 'utf8', timeout: 60_000, maxBuffer: 2 ** 20, stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

export function admit(dir: string, now = new Date()) {
  return localCli(dir, ['durable-task', 'due-run', '--spec', 'omega.agent.json', '--schedule-file', 'nightly.schedule.json',
    '--input-template', 'NightWatch local admission: {taskId} {epochId}', '--now', now.toISOString()]);
}

export function queuedRuns(dir: string) {
  return localCli(dir, ['runs', 'list', '--status', 'queued']);
}

if (import.meta.main) {
  const temp = mkdtempSync(join(tmpdir(), 'nightwatch-admission-'));
  try {
    const job = join(temp, 'job');
    createJob(job, new Date('2026-09-22T12:00:00Z'));
    for (const time of ['2026-09-23T01:59:59Z', '2026-09-23T02:00:04Z', '2026-09-23T02:15:00Z']) {
      const { receipt } = admit(job, new Date(time));
      console.log(JSON.stringify({ time, reason: receipt.records[0].dueReason, key: receipt.records[0].scheduleRunKey, ...receipt.counts }));
    }
    console.log(JSON.stringify({ persistedQueued: queuedRuns(job).runs.length }));
  } finally { await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
