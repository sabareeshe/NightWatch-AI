import { mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { morningReport, type RepairPassport } from './morning.ts';

// root is a trusted, private directory. An abandoned lock is retained for reconciliation.
export function persistPassport(root: string, p: RepairPassport) {
  const id = /^[A-Za-z0-9_-]{1,100}$/;
  const sha = /^[a-f0-9]{40}$/;
  // Windows filenames are case-insensitive and device names are reserved even with extensions.
  if (typeof p.attemptId!=='string' || p.attemptId!==p.attemptId.toLowerCase() || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(p.attemptId)) throw Error('Invalid passport identifiers');
  if (![p.attemptId,p.issueKey,...p.evidenceIds].every(value => typeof value==='string' && id.test(value)) || !sha.test(p.baseSha) || (p.candidateSha!==undefined && !sha.test(p.candidateSha))) throw Error('Invalid passport identifiers');
  const entry = { attemptId:p.attemptId,issueKey:p.issueKey,baseSha:p.baseSha,candidateSha:p.candidateSha,status:p.status,evidenceIds:[...p.evidenceIds],measuredRequests:p.measuredRequests };
  morningReport({elapsedMs:0,observations:[]},[entry]);
  const contents = JSON.stringify(entry)+'\n';
  const file = join(root,entry.attemptId+'.json'), lock=join(root,entry.attemptId+'.lock');
  mkdirSync(lock);
  try {
    try {
      if (readFileSync(file,'utf8')!==contents) throw Error('Conflicting passport');
      return 'reused';
    } catch(error) { if ((error as NodeJS.ErrnoException).code!=='ENOENT') throw error; }
    const staged=join(lock,randomUUID()+'.tmp');
    writeFileSync(staged,contents,{flag:'wx'});
    renameSync(staged,file);
    return 'created';
  } finally { rmdirSync(lock); }
}
