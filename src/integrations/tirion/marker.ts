// Operator-only fixed probe. No CLI arguments or environment-selected task/profile.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, lstat, writeFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { LocalSandbox, InMemorySubagentSessionStore, SubagentSupervisor, createShellSubagentProfile } from '@future-agi/omega-core';
import {homedir} from 'node:os';
const root = resolve(import.meta.dirname,'../../../.nightwatch');
const home = join(root,'astra-marker','home');
const exe = join(homedir(),'AppData','Local','Programs','tirion','tirion.exe');
const git = 'C:\\Program Files\\Git\\cmd\\git.exe';
const marker = 'TIRION_SMOKE_OK';
const digest = 'a0120d2425d74027babed08ad68e85c3453c90135131315fb3baf5af1217726b';
const args = ['--build-provider-profile','chatgpt','--build-base-model','gpt-6.2-astra','--reasoning-effort','low','--mode','build','--access','workspace','--shell-sandbox','required','--allow-tool','write_file','--no-subagents','--no-memory-auto-save','--prompt-permission-mode','fail-on-ask','--ephemeral','--in-process','--max-model-requests','3','--timeout','60','--format','result-json','--prompt','Use write_file once to create marker.txt here containing only TIRION_SMOKE_OK without a newline. Do nothing else.'];
export async function supervisedMarker() {
  if (process.platform !== 'win32' || await realpath(root) !== root || await realpath(home) !== home || createHash('sha256').update(await readFile(exe)).digest('hex') !== digest) throw Error('Host verification failed');
  const dir = await mkdtemp(join(root,'supervised-marker-')); const repo = join(dir,'repo'); await mkdir(repo);
  const env = {SystemRoot:'C:\\Windows', WINDIR:'C:\\Windows', PATH:'C:\\Windows\\System32;C:\\Windows;C:\\Program Files\\Git\\cmd',USERPROFILE:homedir(),LOCALAPPDATA:join(homedir(),'AppData','Local'), APPDATA:join(homedir(),'AppData','Roaming'),TEMP:dir,TMP:dir,TIRION_HOME:home};
  const runGit = (...args:string[]) => execFileSync(git,args,{cwd:repo, env:{...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL'},stdio:['ignore','pipe','pipe'],timeout:10000,encoding:'utf8'});
  runGit('init','--quiet','--template='); if(runGit('remote') !== '') throw Error('Remote configured');
  const sandbox = new LocalSandbox({mode:'local',root:repo,inheritEnv:false,maxOutputBytes:65536});
  const supervisor = new SubagentSupervisor({store:new InMemorySubagentSessionStore()});
  const receipt = {passed:false, process:false, aggregate:false, bytes:false, changes:false};
  try {
    const profile = createShellSubagentProfile({id:'tirion-fixed-marker',command:exe,args,env,timeoutMs:90000});
    const started = await supervisor.start({task:'Fixed marker probe',profile,sandbox});
    const terminal = await supervisor.wait(started.id); const r = terminal?.result;
    receipt.process = terminal?.status === 'succeeded' && r?.exitCode === 0 && !r.timedOut && !r.cancelled;
    const a = JSON.parse(r?.stdout ?? '{}');
    // The result format provides counts, not tool names. The fixed admission list has one member.
    receipt.aggregate = validateAggregate(a);
    const path = join(repo,'marker.txt'); const s = await lstat(path); receipt.bytes = s.isFile() && s.nlink===1 && s.size===marker.length && (await readFile(path)).equals(Buffer.from(marker));
    receipt.changes = (await readdir(repo)).sort().join('|')==='.git|marker.txt' && runGit('status','--porcelain=v1','--untracked-files=all')==='?? marker.txt\n' && runGit('remote')==='';
    receipt.passed = Object.values(receipt).slice(1).every(Boolean);
  } catch { /* Fail closed, never serialize raw worker diagnostics. */ }
  finally { supervisor.dispose(); await sandbox.dispose(); await writeFile(join(dir,'receipt.json'),JSON.stringify(receipt)+'\n',{flag:'wx'}); }
  return {dir,...receipt};
}
export function validateAggregate(a:any) { return a?.schema_version===1 && a.outcome?.status==='completed' && a.exit_code===0 && a.tools?.calls===1 && a.tools?.successes===1 && a.tools?.errors===0 && a.tools?.denials===0 && a.permissions?.mode==='fail-on-ask' && a.permissions?.auto_approved===0 && a.permissions?.denied===0 && a.approval_bypass===false && a.sandbox_degraded===false && Number.isInteger(a.model_steps) && a.model_steps>=1 && a.model_steps<=3 && a.effective_model==='gpt-6.2-astra'; }
if(import.meta.main){ const r = await supervisedMarker(); console.log(r); if(!r.passed)process.exitCode=1; }
