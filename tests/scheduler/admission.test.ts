import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { admit, cliRoot, createJob, queuedRuns } from '../../src/scheduler/admission.ts';

const schedule = (dir: string) => JSON.parse(readFileSync(join(dir, 'nightly.schedule.json'), 'utf8'));

test('init before 02:00 UTC seeds the previous night and refuses to overwrite it', t => {
  const parent = mkdtempSync(join(tmpdir(), 'nightwatch-init-'));
  t.after(() => rm(parent, { recursive: true, maxRetries: 5, retryDelay: 200 }));
  const dir = join(parent, 'job');
  createJob(dir, new Date('2026-01-01T01:59:59Z'));
  assert.throws(() => createJob(dir), { code: 'EEXIST' });
  assert.equal(schedule(dir).lastRunAt, '2025-12-31T02:00:00.000Z');
});

test('installed Omega CLI admits only the due epoch and reuses its persisted queued run', {
  skip: cliRoot() ? false : '@future-agi/omega CLI not installed; no scheduling integration exercised',
}, t => {
  const parent = mkdtempSync(join(tmpdir(), 'nightwatch-due-'));
  t.after(() => rm(parent, { recursive: true, maxRetries: 5, retryDelay: 200 }));
  const dir = join(parent, 'job');
  createJob(dir, new Date('2026-09-22T02:00:00Z'));
  const before = admit(dir, new Date('2026-09-23T01:59:59Z'));
  assert.equal(before.receipt.records[0].dueReason, 'not_due');
  assert.equal(before.receipt.counts.queued, 0);
  assert.deepEqual(before.runs, []);

  const first = admit(dir, new Date('2026-09-23T02:00:04Z'));
  assert.equal(first.receipt.counts.queued, 1);
  const key = 'nightwatch-nightly::scout::scout-20260923T020000Z';
  assert.equal(first.receipt.records[0].scheduleRunKey, key);
  const repeat = admit(dir, new Date('2026-09-23T02:15:00Z'));
  assert.equal(repeat.receipt.counts.queued, 0);
  assert.equal(repeat.receipt.counts.alreadyQueued, 1);
  assert.equal(repeat.receipt.records[0].scheduleRunKey, key);
  const { runs } = queuedRuns(dir);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].id, first.runs[0].id);
  assert.equal(runs[0].id, repeat.runs[0].id);
  assert.equal(runs[0].metadata.durableTaskScheduleRunKey, key);
  assert.equal(runs[0].status, 'queued');
  assert.equal(runs[0].startedAt, null);
  assert.equal(schedule(dir).lastRunAt, '2026-09-22T02:00:00.000Z');
});
