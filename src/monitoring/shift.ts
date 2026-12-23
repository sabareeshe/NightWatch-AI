import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { discoveryCycle } from '../workflows/discovery.ts';
import { admit, cliRoot, createJob } from '../scheduler/admission.ts';

// A real-clock admission in the evidence directory; no worker drains its private store.
function admissionProbe(root: string) {
  if (!cliRoot()) return { status: 'unavailable' };
  const job = join(root, 'admission'); createJob(job);
  const { receipt } = admit(job);
  return { status: 'observed', reason: receipt.records[0].dueReason, counts: receipt.counts };
}

export async function monitor(root: string, opts: { samples?: number; intervalMs?: number; signal?: AbortSignal; fixture?: typeof fetch } = {}) {
  const { samples = 2, intervalMs = 3000, signal, fixture } = opts;
  if (!Number.isInteger(samples) || samples < 1 || samples > 5 || !Number.isInteger(intervalMs) || intervalMs < 0 || intervalMs > 10000) throw Error('Invalid short-shift bounds');
  mkdirSync(root); // fresh coordinator-owned output only; never overwrite an interrupted shift
  const start = performance.now(), mode = fixture ? 'fixture' : 'live';
  const report = { mode, startedAt: new Date().toISOString(), updatedAt: '', elapsedMs: 0, requestedSamples: samples, intervalMs, status: 'in_progress', scheduler: {} as ReturnType<typeof admissionProbe>, observations: [] as { runId: string; observation: NonNullable<Awaited<ReturnType<typeof discoveryCycle>>['observation']> }[] };
  function save() {
    report.updatedAt = new Date().toISOString(); report.elapsedMs = Math.round(performance.now() - start);
    writeFileSync(join(root, 'report.tmp'), JSON.stringify(report, null, 2)); renameSync(join(root, 'report.tmp'), join(root, 'report.json'));
  }
  save();
  try {
    signal?.throwIfAborted();
    report.scheduler = fixture ? {status:'not_requested'} : admissionProbe(root); save();
    for (let i = 0; i < samples; i++) {
      if (i) await sleep(intervalMs, undefined, { signal });
      signal?.throwIfAborted();
      const transport: typeof fetch = (url, init) => (fixture ?? fetch)(url, { ...init, signal: signal && init?.signal ? AbortSignal.any([signal, init.signal]) : signal ?? init?.signal });
      const receipt = await discoveryCycle(join(root, 'cycles'), transport, mode);
      if (!receipt.observation) throw Error('Missing observation');
      report.observations.push({runId:receipt.runId, observation:receipt.observation}); save();
      signal?.throwIfAborted();
      if (receipt.observation.outcome !== 'IDLE') { report.status = 'requires_triage'; break; }
    }
    if (report.status === 'in_progress') report.status = 'sampled_idle';
  } catch (error) {
    report.status = signal?.aborted ? 'interrupted' : 'failed';
    if (!signal?.aborted) throw error;
  } finally { save(); }
  return report;
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw Error('Usage: node src/monitoring/shift.ts <new-report-directory>');
  const controller = new AbortController(); const stop = () => controller.abort();
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  try { const r = await monitor(process.argv[2], {signal:controller.signal}); console.log(JSON.stringify(r)); if (r.status !== 'sampled_idle') process.exitCode = 1; }
  finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
}
