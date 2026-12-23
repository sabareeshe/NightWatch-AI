// Fixed operator-only candidate. Nothing from a task, model, or receipt is used as a command.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { InMemorySubagentSessionStore, LocalSandbox, SubagentSupervisor, createShellSubagentProfile } from '@future-agi/omega-core';

const nightwatch = resolve(import.meta.dirname, '../../.nightwatch');
const nemotron = ['nemotron-repair','nemotron-verify','nemotron-init'].includes(process.argv[2]);
const run = join(nightwatch, nemotron ? 'toggly-nemotron' : 'toggly-registry-init');
const repo = join(run, 'repo');
const deps = join(run, 'trusted-node_modules');
const baseline = '8275a6c8f7466553215e1623155074b890a66a4e';
const target = 'src/client/store.ts';
import {homedir} from 'node:os';
const exe = join(homedir(),'AppData','Local','Programs','tirion','tirion.exe');
const installedWorker = join(homedir(),'AppData','Local','Programs','tirion','.tirion.exe.releases','0feec39c214d3a3cb881ee71308b964eaa65f49fd54fa68f1a130890e240426c','tirion.exe');
const workerExe = nemotron ? installedWorker : exe;
const executableDigest = nemotron ? 'fc5f78532394624ad923cb31cffec542da84756aa69a9d3276d3fa0d119842a0' : 'a0120d2425d74027babed08ad68e85c3453c90135131315fb3baf5af1217726b';
const gitExe = 'C:\\Program Files\\Git\\cmd\\git.exe';
const env = {SystemRoot:'C:\\Windows', WINDIR:'C:\\Windows', PATH:'C:\\Windows\\System32;C:\\Windows;C:\\Program Files\\Git\\cmd',USERPROFILE:homedir(),LOCALAPPDATA:join(homedir(),'AppData','Local'), APPDATA:join(homedir(),'AppData','Roaming'), TEMP:run, TMP:run, TIRION_HOME:nemotron ? join(run,'home') : join(nightwatch,'astra-marker','home')};
const gitEnv = {...env, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:'NUL', GIT_OPTIONAL_LOCKS:'0', GIT_TERMINAL_PROMPT:'0'};
const git = (...args: string[]) => execFileSync(gitExe, ['-c','core.hooksPath=NUL','-c','core.autocrlf=false','-c','protocol.allow=never','-c','protocol.file.allow=always', ...args], {cwd:repo, env:gitEnv, stdio:['ignore','pipe','pipe'],timeout:15000,encoding:'utf8'});
const original = `    if (revision && this.hasDefinitionsBody) this.definitionsRevision = revision.replace(/^"+|"+$/g, '');`;
const replacement = `    if (revision && this.hasDefinitionsBody) {
      let start = 0;
      let end = revision.length;
      while (start < end && revision[start] === '"') start++;
      while (end > start && revision[end - 1] === '"') end--;
      this.definitionsRevision = revision.slice(start, end);
    }`;
export const repairPatch = {operations:[{kind:'search_replace', path:target, search:original, replace:replacement, allow_multiple:false, start_line:null}], then_run:null} as const;
const prompt = `Make the only authorized local change for Sonar S8786 issue AaKToqDTcw2ZqsRfJFjF. Read src/client/store.ts, then use apply_patch exactly once with this JSON payload:\n${JSON.stringify(repairPatch)}\nDo not run any commands, change tests or other files, stage changes, commit, or use network tools. Finish after the one patch succeeds.`;
const model = nemotron ? 'nvidia/nemotron-3.5-lightning-30b-a3b' : 'gpt-6.2-astra';
const args = ['--build-provider-profile',nemotron ? 'nightwatch-nvidia' : 'chatgpt','--build-base-model',model,'--reasoning-effort','low','--mode','build','--access','workspace','--shell-sandbox','required','--allow-tool','read_slice','--allow-tool','apply_patch','--no-subagents','--no-memory-auto-save','--prompt-permission-mode','fail-on-ask','--ephemeral','--in-process','--max-model-requests','3','--timeout','60','--format','result-json','--prompt','-'];
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function checkoutInvariants(status: string) {
  check(await realpath(repo) === repo, 'Candidate checkout path is not canonical');
  check(git('rev-parse','HEAD').trim() === baseline, 'Wrong candidate baseline');
  check(git('remote') === '', 'Candidate has a configured remote');
  check(git('status','--porcelain=v1','--untracked-files=all','--ignored=matching') === status, 'Unexpected index or worktree contents');
}

type WorkerResult = {exitCode?: number | null; timedOut?: boolean; cancelled?: boolean; stdout?: string; stderr?: string};

function parseAggregate(stdout?: string) {
  if (typeof stdout !== 'string' || stdout.length > 65536) return null;
  try {
    const value = JSON.parse(stdout);
    return value?.schema_version === 1 ? value : null;
  } catch { return null; }
}

export function classifyRepairResult(status: unknown, result?: WorkerResult, aggregate = parseAggregate(result?.stdout)) {
  const omegaStatus = status === 'succeeded' || status === 'failed' || status === 'timed_out' || status === 'cancelled' ? status : 'unknown';
  const exitCode = typeof result?.exitCode === 'number' && Number.isInteger(result.exitCode) && result.exitCode >= 0 && result.exitCode <= 255 ? result.exitCode : null;
  const outcome = aggregate?.outcome?.status;
  const tirionStatus = outcome === 'completed' || outcome === 'failed' || outcome === 'timed_out' || outcome === 'cancelled' ? outcome : 'unknown';
  const count = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1000 ? value : null;
  const modelSteps = count(aggregate?.model_steps);
  const toolCalls = count(aggregate?.tools?.calls);
  const stderr = typeof result?.stderr === 'string' ? result.stderr.slice(0,65536) : '';
  // Stderr matches are hints only: emit allowlisted labels, never matched text or paths.
  const hint = /win32(?: error)?\s*(?:\(|[:=])?\s*5\b|\(os error 5\)|\bAccess is denied\b/i.test(stderr) ? 'access-denied' :
    /\b(?:shell )?sandbox (?:backend )?(?:is )?(?:unavailable|unsupported)\b/i.test(stderr) ? 'sandbox-unavailable' :
    /\bspawn\b[^\r\n]{0,120}\b(?:ENOENT|EACCES|EPERM)\b/.test(stderr) ? 'spawn-error' : 'none';
  const category = result?.timedOut === true || omegaStatus === 'timed_out' || tirionStatus === 'timed_out' ? 'timeout' :
    result?.cancelled === true || omegaStatus === 'cancelled' || tirionStatus === 'cancelled' ? 'cancelled' :
    aggregate?.approval_bypass === true || aggregate?.sandbox_degraded === true ? 'policy-violation' :
    (count(aggregate?.permissions?.denied) ?? 0) > 0 || (count(aggregate?.tools?.denials) ?? 0) > 0 ? 'permission-denied' :
    exitCode === 2 ? 'cli-usage' : exitCode === 75 ? 'provider-unreachable' :
    omegaStatus === 'succeeded' && exitCode === 0 && tirionStatus === 'completed' ? 'completed' :
    !result ? 'no-result' : !aggregate ? 'exit-without-aggregate' : 'failed-with-aggregate';
  const exitClassification = ['success','incomplete','connection_lost','budget_cap','permission_fail','structured_output_invalid'].find(v => v === aggregate?.exit_classification) ?? null;
  const outcomeReason = aggregate?.outcome?.reason === 'step_limit' ? 'step_limit' : null;
  return {category, omegaStatus, exitCode, tirionStatus, modelSteps, toolCalls, hint, exitClassification, outcomeReason};
}

async function repair() {
  await checkoutInvariants('');
  check(sha(await readFile(join(repo,'.git','config'))) === await readFile(join(run,'config.sha256'),'utf8'), 'Git config changed before launch');
  check(git('show',`${baseline}:${target}`).split(original).length === 2, 'S8786 baseline statement not found exactly once');
  check(await realpath(env.TIRION_HOME) === env.TIRION_HOME && sha(await readFile(workerExe)) === executableDigest, 'Tirion host pin failed');
  check((await lstat(join(deps,'vitest','vitest.mjs'))).isFile(), 'Trusted test dependencies are not staged outside the candidate');
  const receipt = join(run,'repair-receipt.json');
  await writeFile(join(run,'dispatch-started'), 'once\n',{flag:'wx'});
  const sandbox = new LocalSandbox({mode:'local',root:repo,inheritEnv:false,maxOutputBytes:65536});
  const supervisor = new SubagentSupervisor({store:new InMemorySubagentSessionStore()});
  let passed = false;
  let disposition = 'launch-or-supervisor-error';
  let diagnostics = classifyRepairResult(undefined);
  try {
    const profile = createShellSubagentProfile({id:'toggly-s8786-fixed',command:workerExe,args,env,timeoutMs:90000});
    const started = await supervisor.start({task:'Fixed local Toggly S8786 candidate',stdin:nemotron ? 'Read only src/client/store.ts. Resolve SonarCloud typescript:S8786 in the definitionsRevision quote normalization using a linear two-ended scan and revision.slice(start, end). Preserve behavior. Use apply_patch only for this file. No commands, commits, tests or other changes.' : prompt,profile,sandbox});
    const terminal = await supervisor.wait(started.id);
    const result = terminal?.result;
    const a = parseAggregate(result?.stdout);
    diagnostics = classifyRepairResult(terminal?.status, result, a);
    disposition = diagnostics.category;
    check(terminal?.status === 'succeeded' && result?.exitCode === 0 && !result.timedOut && !result.cancelled, 'worker-did-not-complete');
    check(a?.schema_version === 1 && a.outcome?.status === 'completed' && a.exit_code === 0 &&
      a.permissions?.mode === 'fail-on-ask' && a.permissions?.auto_approved === 0 && a.permissions?.denied === 0 &&
      a.approval_bypass === false && a.sandbox_degraded === false && a.effective_model === model &&
      Number.isInteger(a.model_steps) && a.model_steps >= 1 && a.model_steps <= 3 &&
      Number.isInteger(a.tools?.calls) && a.tools.calls >= 2 && a.tools.calls === a.tools.successes &&
      a.tools.errors === 0 && a.tools.denials === 0, 'restricted-aggregate-rejected');
    passed = true;
  } catch (error) {
    // Persist only bounded OS/worker status or an internal verification stage, never raw provider output.
    if (error instanceof Error && error.message === 'restricted-aggregate-rejected') disposition = 'restricted-aggregate-rejected';
  } finally {
    supervisor.dispose();
    await sandbox.dispose();
    await writeFile(receipt, JSON.stringify({passed, disposition, diagnostics})+'\n', {flag:'wx'});
  }
  check(passed, disposition);
}

async function verifyWorktree() {
  const trusted = (...args: string[]) => execFileSync(gitExe, ['-C',join(nightwatch,'toggly-publication'),'-c','core.hooksPath=NUL',...args],
    {cwd:run,env:gitEnv,stdio:['ignore','pipe','pipe'],timeout:15000});
  const files = new Map<string, string>();
  for (const entry of trusted('ls-tree','-r','-z',baseline).toString().split('\0').filter(Boolean)) {
    const match = /^100(?:644|755) blob ([a-f0-9]{40})\t(.+)$/.exec(entry);
    check(match, 'Unexpected baseline tree entry');
    files.set(match[2],match[1]);
  }
  const visited = new Set<string>();
  async function visit(directory: string, relative: string) {
    for (const entry of await readdir(directory,{withFileTypes:true})) {
      if (!relative && entry.name === '.git') continue;
      const path = join(directory,entry.name);
      const key = relative + entry.name;
      check(await realpath(path) === path, 'Noncanonical candidate path');
      if (entry.isDirectory()) {
        check([...files.keys()].some(file => file.startsWith(key+'/')), 'Unexpected candidate directory');
        await visit(path,key+'/');
      } else {
        const blob = files.get(key);
        check(entry.isFile() && blob && (await lstat(path)).nlink === 1, 'Unexpected file in candidate tree');
        const bytes = await readFile(path);
        const expected = trusted('cat-file','blob',blob);
        check(bytes.equals(key === target ? Buffer.from(expected.toString().replace(original,replacement)) : expected), 'Candidate bytes differ from admitted patch: '+key);
        visited.add(key);
      }
    }
  }
  await visit(repo,'');
  check(visited.size === files.size, 'Candidate is missing baseline paths');
}

async function verify() {
  check(sha(await readFile(join(repo,'.git','config'))) === await readFile(join(run,'config.sha256'),'utf8'), 'Git config changed');
  check(JSON.parse(await readFile(join(run,'repair-receipt.json'),'utf8')).passed === true, 'No successful restricted worker result');
  await checkoutInvariants(` M ${target}\n`);
  await verifyWorktree();
  const path = join(repo, target);
  const stat = await lstat(path);
  check(stat.isFile() && stat.nlink === 1 && await realpath(path) === path, 'Edited path is not a regular private file');
  const base = git('show',`${baseline}:${target}`);
  const actual = await readFile(path);
  check(actual.equals(Buffer.from(base.replace(original,replacement))), 'Candidate changes more than the exact boundary scan');
  // Independent behavior check of the new scan against the original normalization.
  const trim = (value: string) => {
    let start = 0, end = value.length;
    while (start < end && value[start] === '"') start++;
    while (end > start && value[end-1] === '"') end--;
    return value.slice(start,end);
  };
  let cases = 0;
  function equivalent(value: string, depth: number) {
    check(trim(value) === value.replace(/^"+|"+$/g,''), 'Normalization changed');
    cases++;
    if (depth) for (const next of ['"', 'x', ' ', '\n', '\r', '\u2028', '\ud800']) equivalent(value+next, depth-1);
  }
  equivalent('',5);
  // Stage dependencies only after verifying all tracked source and tests.
  await rename(deps, join(repo,'node_modules'));
  try {
    const r=spawnSync(process.execPath,[join(repo,'node_modules','vitest','vitest.mjs'),'run','--maxWorkers=1','--reporter=json'],{cwd:repo,env:{...gitEnv,CI:'1'},encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
    let report;try{report=JSON.parse(r.stdout??'');}catch{/* runner may fail before emitting JSON */}
    const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;
    const diagnostic=[r.stderr,r.stdout].join('\n');
    const labels=['ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND','ENOENT','EPERM','EACCES','Cannot find module','Cannot find package','failed to load config','No test files found','Startup Error','Failed to load','worker','timeout'].filter(s=>diagnostic.toLowerCase().includes(s.toLowerCase()));
    const packages=['rollup','esbuild','vite','vitest','@rollup/rollup-win32-x64-msvc','@esbuild/win32-x64','jsdom','happy-dom','astro'].filter(s=>diagnostic.includes(s));
    await writeFile(join(run,`vitest-${Date.now()}.json`),JSON.stringify({exit:r.status,total:count(report?.numTotalTests),passed:count(report?.numPassedTests),failed:count(report?.numFailedTests),labels,packages,failures:(report?.testResults??[]).flatMap((suite:any)=>(suite.assertionResults??[]).filter((a:any)=>a.status==='failed').map((a:any)=>({testHash:sha(String(a.fullName)),title:/^[a-zA-Z0-9 ,._():/-]{1,160}$/.test(a.title)?a.title:null,location:(String(a.failureMessages).match(/[\w-]+\.(?:spec|test)\.[jt]sx?:\d+:\d+/)||[])[0]??null,hints:['not defined','not found','not recognized','expected','spawn','ENOENT','could not','Cannot','Timeout','Command failed','AssertionError','TypeError','Error:'].filter(v=>String(a.failureMessages).includes(v)),file:typeof suite.name==='string'&&/^[\w.-]+\.test\.ts$/.test(suite.name.split(/[\\/]/).pop())?suite.name.split(/[\\/]/).pop():null,category:/test timed out|timeout of \d+ms/i.test(String(a.failureMessages))?'test_timeout':/AssertionError/.test(String(a.failureMessages))?'assertion':'other'}))).slice(0,8)})+'\n',{flag:'wx'});
    check(r.status===0&&report?.success===true&&report.numPassedTests>0&&report.numFailedTests===0,'trusted suite invocation failed');
  } finally {
    await rename(join(repo,'node_modules'), deps);
  }
  await checkoutInvariants(` M ${target}\n`);
  await verifyWorktree();
  check((await readFile(path)).equals(actual), 'Candidate changed during validation');
  await writeFile(join(run,'verification.json'), JSON.stringify({baseline,target,cases,testsPassed:true,checkout:repo,candidateSha256:sha(actual)})+'\n', {flag:'wx'});
  console.log(`Verified ${repo}; ${cases} normalization cases; unchanged Vitest suite passed`);
}

if (import.meta.main) {
  const mode = process.argv[2];
  check(process.argv.length === 3, 'Expected one fixed stage');
  if (mode === 'repair' || mode === 'nemotron-init') {
    // Observe terminal Node failures without intercepting exit or retaining exception text.
    process.once('uncaughtExceptionMonitor', (err: NodeJS.ErrnoException) => {
      const code = ['EEXIST','ENOENT','EACCES','EPERM','EPIPE','ENOMEM','ENOSPC','EINVAL'].find(c => c === err?.code) ?? 'unknown';
      try { writeFileSync(join(run,'supervisor-failure.json'),JSON.stringify({code})+'\n',{flag:'wx'}); } catch { /* preserve the original failure */ }
    });
    // Initialization-only revision: the controller retains its original job fence.
    await checkoutInvariants('');
    check(sha(await readFile(workerExe)) === executableDigest, 'Tirion host pin failed');
    await writeFile(join(run,'init-started'),'once\n',{flag:'wx'});
    const sandbox = new LocalSandbox({mode:'local',root:repo,inheritEnv:false,maxOutputBytes:65536});
    const supervisor = new SubagentSupervisor({store:new InMemorySubagentSessionStore()});
    try {
      const initArgs = args.filter((v,i) => v !== 'apply_patch' && !(v === '--allow-tool' && args[i+1] === 'apply_patch'));
      // --prompt - consumes the single fixed slash command from stdin.
      const profile = createShellSubagentProfile({id:'registry-init-only',command:workerExe,args:initArgs,env,timeoutMs:90000});
      const started = await supervisor.start({task:'Initialize disposable workspace',stdin:'/help',profile,sandbox});
      const terminal = await supervisor.wait(started.id);
      const result = terminal?.result;
      const a = parseAggregate(result?.stdout);
      const missingInstances = /no such table: instances/i.test([a?.error,a?.outcome?.reason,result?.stderr].filter(v => typeof v === 'string').join('\n'));
      const diagnostics = classifyRepairResult(terminal?.status,result,a);
      await writeFile(join(run,'init-receipt.json'),JSON.stringify({missingInstances,diagnostics})+'\n',{flag:'wx'});
      check(terminal?.status === 'succeeded' && result?.exitCode === 0 && diagnostics.modelSteps === 0 && diagnostics.toolCalls === 0,'Workspace initialization not verified');
    } finally { supervisor.dispose(); await sandbox.dispose(); }
  }
  else if (mode === 'nemotron-repair') await repair();
  else if (mode === 'verify' || mode === 'nemotron-verify') {
    try { await verify(); } catch (e) {
      const msg=e instanceof Error?e.message:'';
      const stage=['Git config changed','No successful restricted worker result','Unexpected index or worktree contents','Candidate bytes differ from admitted patch','Candidate is missing baseline paths','Wrong candidate baseline','Candidate checkout path is not canonical','Unexpected candidate directory','Noncanonical candidate path','Normalization changed','Candidate changes more than the exact boundary scan'].find(s=>msg.startsWith(s))??(msg.includes('vitest.mjs')?'trusted suite invocation failed':msg.startsWith('Command failed:')?'trusted command failed':'verification error');
      await writeFile(join(run,'guardian-diagnostic.json'),JSON.stringify({stage})+'\n',{flag:'wx'});throw Error(stage);
    }
  }
  else throw new Error('Unknown fixed candidate stage');
}
