import { execFileSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
// Git for Windows recognizes the POSIX null device spelling.
const devNull = '/dev/null';

const oid = /^[0-9a-f]{40}$/;
const fail = (): never => { throw new Error('Candidate scope could not be verified'); };
function eligible(path: string) {
  return /^src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.ts$/.test(path) &&
    !/[^A-Za-z0-9_./-]|test|spec|fixture|mock|config|auth|credential|secret|token|password|security|permission|session|login|crypto|policy|policies|middleware|vendor|generated|node_modules|^(?:.*\/)?(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|\/)/i.test(path);
}

/** Call only with a coordinator-bound native Git repository and independently approved paths. */
export function inspectCandidate(repo: string, base: string, candidate: string, authorizedPaths: readonly string[]) {
  if (!isAbsolute(repo) || realpathSync.native(repo) !== resolve(repo) || basename(repo) !== 'nightwatch-target' ||
      !lstatSync(join(repo, '.git')).isDirectory() || ![base,candidate].every(x => x.length === 40 && oid.test(x)) ||
      !authorizedPaths.length || !authorizedPaths.every(eligible)) fail();
  const env: NodeJS.ProcessEnv = { PATH: process.platform==='win32'?'C:\\Windows\\System32':'/usr/bin:/bin', SystemRoot: process.platform==='win32'?'C:\\Windows':undefined,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull, GIT_NO_REPLACE_OBJECTS: '1', GIT_ALLOW_PROTOCOL: '',
    GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  function git(...args: string[]) {
    try {
      return execFileSync(process.platform==='win32'?'C:\\Program Files\\Git\\cmd\\git.exe':'/usr/bin/git', ['--no-pager', `--git-dir=${join(repo,'.git')}`, '-c', `core.hooksPath=${devNull}`, '-c', 'core.fsmonitor=false', ...args],
        { env, timeout: 10000, maxBuffer: 1024*1024, stdio: ['ignore','pipe','pipe'] }).toString('latin1');
    } catch { return fail(); }
  }
  for (const sha of [base,candidate]) if (git('cat-file','-t',sha).trimEnd() !== 'commit') fail();
  if (git('rev-list','--parents','-n','1',candidate).trimEnd() !== `${candidate} ${base}`) fail();
  const fields = git('diff-tree','--raw','-r','-z','--no-abbrev','--no-commit-id','--no-renames','--no-ext-diff','--no-textconv','--ignore-submodules=none',base,candidate,'--').split('\0');
  if (fields.pop() !== '' || !fields.length || fields.length % 2) fail();
  const paths = [] as string[];
  for (let i=0;i<fields.length;i+=2) {
    const file = fields[i+1];
    if (!/^:100644 100644 [0-9a-f]{40} [0-9a-f]{40} M$/.test(fields[i]) || !eligible(file) || !authorizedPaths.includes(file)) fail();
    paths.push(file);
  }
  return { base, candidate, paths };
}
