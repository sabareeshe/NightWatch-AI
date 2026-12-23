// Offline view of fixed coordinator-owned receipts; never serve the private run tree.
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {renderMorning} from './render.ts';
import {listSupervisedPassports} from '../workflows/repair-dispatch.ts';
import {listRuns} from '../workflows/run-record.ts';
import {reconcileAttempts} from './attempts.ts';
const root=resolve(import.meta.dirname,'../../.nightwatch');
function receipt(relative:string) {
  const path=join(root,relative);
  try {
    const st=lstatSync(path);
    if(!st.isFile() || st.size>65536 || realpathSync(path)!==path) throw Error('Unsafe receipt');
    return JSON.parse(readFileSync(path,'utf8'));
  } catch(e) {if((e as NodeJS.ErrnoException).code==='ENOENT') return null; throw Error('Invalid local receipt: '+relative);}
}
export function evidenceView() {
  const shift=receipt('short-shift-receipt-fix/report.json');
  const init=receipt('toggly-registry-init/init-receipt.json');
  const repair=receipt('toggly-s8786-supervisor-diagnostic/repair-receipt.json');
  if(shift && (shift.mode!=='live' || !Array.isArray(shift.observations) || !shift.observations.every((s:any)=>typeof s.runId==='string' && s.observation?.project==='sabareeshe_nightwatch-target' && Number.isSafeInteger(s.observation.unresolved) && s.observation.unresolved>=0))) throw Error('Invalid shift evidence');
  if(init && typeof init.missingInstances!=='boolean') throw Error('Invalid initialization evidence');
  if(repair && typeof repair.passed!=='boolean') throw Error('Invalid repair evidence');
  const passports=reconcileAttempts();
  const summary=shift ? JSON.parse(renderMorning(shift,passports).json) : null;
  const publicReceipt=JSON.parse(readFileSync(new URL('../../submission/public-receipt.json',import.meta.url),'utf8'));
  const supervisedRepairs=listSupervisedPassports(root);
  const local=supervisedRepairs.find(p=>p.attemptId===publicReceipt.attemptId);
  if(local){if(local.guardianReceipt!==publicReceipt.guardianReceipt)throw Error('Conflicting Guardian evidence');Object.assign(local,{pr:publicReceipt.pr,head:publicReceipt.head,qualityGate:publicReceipt.qualityGate,sonarResolution:'not verified',reason:'published; original issue resolution unverified'});}
  const updated=receipt('toggly-nemotron/init-receipt.json');
  const startup=updated?.diagnostics?.exitCode===1&&updated.diagnostics.modelSteps===0&&updated.diagnostics.toolCalls===0
    ? 'Tirion 0.6.0.998: fenced initialization failed before model or tool activity' : null;
  const morning={mode:'recorded evidence',liveExecution:false,observationSamples:summary?.scans??null,supervisedAttempts:supervisedRepairs.length,blocked:supervisedRepairs.filter(p=>p.status==='blocked').length,quarantined:supervisedRepairs.filter(p=>p.status==='quarantined').length,candidatesVerified:supervisedRepairs.filter(p=>p.status==='candidate verified').length,prsVerified:publicReceipt.qualityGate==='OK'?1:0,liveRepairRecovery:'not demonstrated',sixHourMaintenance:'not demonstrated',nextAction:'Review the published repair PR. Original issue resolution and six-hour maintenance remain unverified.'};
  return {publicReceipt,morning,startup,supervisedRepairs,runs:listRuns(root),passports,monitor:summary && {repository:'sabareeshe/nightwatch-target',samples:summary.scans,idle:summary.idleSamples,elapsedMs:summary.elapsedMs},repair:repair ? {repository:'sabareeshe/nightwatch-toggly-target',issue:'AaKToqDTcw2ZqsRfJFjF',status:repair.passed?'awaiting independent verification':'failed',tests:'no candidate test evidence in this receipt',pr:'not verified'} : null, initialization:init ? (init.missingInstances?'blocked: no such table: instances':'see initialization receipt') : null,automaticMerge:false};
}
export function renderBriefing(e= evidenceView()) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>NightWatch | Evidence</title><main><h1>NightWatch morning briefing</h1><p>Recorded activity, not live agent status. Automatic merging disabled.</p><h2>Morning report</h2><p>${e.morning.supervisedAttempts} supervised assignments: ${e.morning.blocked} blocked, ${e.morning.quarantined} quarantined, ${e.morning.candidatesVerified} candidates verified, ${e.morning.prsVerified} PRs verified.</p><p>Live repair recovery: ${e.morning.liveRepairRecovery}. Six-hour maintenance: ${e.morning.sixHourMaintenance}.</p><h2>Discovery</h2><p>${e.monitor?`${e.monitor.repository}: ${e.monitor.samples} samples, ${e.monitor.idle} idle; ${e.monitor.elapsedMs} ms observed.`:'No recorded shift.'}</p><h2>Published Toggly repair (recorded)</h2><p><a href="https://github.com/sabareeshe/nightwatch-toggly-target/pull/1">PR #1</a>: exact-head gate passed; original issue resolution unverified. Guardian passed 425 tests and 19,608 normalization cases. Live discovery checkpoint recovery was demonstrated, not repair-time recovery.</p><h2>Earlier Toggly attempt</h2><p>${e.repair?`${e.repair.issue}: ${e.repair.status}. Tests: ${e.repair.tests}. PR: ${e.repair.pr}.`:'No recorded repair.'}</p><h2>Operator action</h2><p>${e.startup??e.initialization??'No initialization receipt.'}</p><p>${e.morning.nextAction}</p><h2>Coordinator runs (${e.runs.length})</h2><ul>${e.runs.map(r=>`<li>${r.id}: ${r.reason} — ${r.roles.Surgeon}; ${r.roles.Guardian}</li>`).join('')||'<li>No runs recorded</li>'}</ul><h2>Supervised repair attempts</h2><ul>${e.supervisedRepairs.map(p=>`<li>${p.id}: ${p.status} — ${p.reason}</li>`).join('')||'<li>No attempts recorded</li>'}</ul><h2>Historical repair passports</h2><ul>${e.passports.map(p=>`<li>${p.attemptId}: ${p.status} — ${p.reason}</li>`).join('')||'<li>No attempts recorded</li>'}</ul></main></html>`;
}
if(import.meta.main){
  if(process.argv[2]==='--json') console.log(JSON.stringify(evidenceView(),null,2));
  else if(process.argv.length===2) console.log(renderBriefing());
  else throw Error('Usage: node src/reporting/demo.ts [--json]');
}
