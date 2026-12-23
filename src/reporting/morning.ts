// Reporting is observational. None of this module's outputs can authorize promotion.
export type RepairPassport = {
  attemptId: string;
  issueKey: string;
  baseSha: string;
  candidateSha?: string;
  status: 'blocked' | 'rejected' | 'observed';
  evidenceIds: readonly string[];
  measuredRequests?: number;
};
export function morningReport(shift: { elapsedMs: number; observations: readonly { runId: string; observation: { outcome: string } }[] }, passports: readonly RepairPassport[]) {
  const ids = new Set<string>();
  const counts = { blocked: 0, rejected: 0, observed: 0 };
  let requests = 0;
  let unmeasured = 0;
  for (const p of passports) {
    if (!p.attemptId || ids.has(p.attemptId)) throw Error('Missing or duplicate attempt identity');
    ids.add(p.attemptId);
    if (!Object.hasOwn(counts,p.status)) throw Error('Invalid attempt status');
    counts[p.status]++;
    if (p.measuredRequests === undefined) unmeasured++;
    else {
      if (!Number.isSafeInteger(p.measuredRequests) || p.measuredRequests < 0 || !Number.isSafeInteger(requests + p.measuredRequests)) throw Error('Invalid measured usage');
      requests += p.measuredRequests;
    }
  }
  const scans = new Set(shift.observations.map(s => s.runId));
  if (scans.size !== shift.observations.length || !Number.isSafeInteger(shift.elapsedMs) || shift.elapsedMs < 0) throw Error('Invalid shift receipt');
  return { elapsedMs: shift.elapsedMs, scans: scans.size, idleSamples: shift.observations.filter(s => s.observation.outcome === 'IDLE').length, attempts: counts, measuredRequests: passports.length === unmeasured ? null : requests, unmeasuredAttempts: unmeasured, verifiedRepairs: 0, promotionAuthorized: false as const };
}
