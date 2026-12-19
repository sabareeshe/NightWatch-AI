import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectCandidate } from '../../src/policies/scope.ts';

test('only exact preapproved regular-file modifications pass', t => {
  const dir = mkdtempSync(join(tmpdir(),'scope-'));
  t.after(() => rmSync(dir,{ recursive:true,force:true }));
  const repo = join(realpathSync.native(dir),'nightwatch-target');
  mkdirSync(join(repo,'src'),{recursive:true});
  const git = (...a: string[]) => execFileSync('git',['-c','user.name=Fixture','-c','user.email=f@example.invalid','-c','commit.gpgsign=false',...a],{cwd:repo,encoding:'utf8'}).trim();
  git('init','-q');
  const path = 'src/widget.ts';
  writeFileSync(join(repo,path),'a'); git('add','.'); git('commit','-qm','base'); const base = git('rev-parse','HEAD');
  writeFileSync(join(repo,path),'b'); git('commit','-qam','candidate'); const candidate = git('rev-parse','HEAD');
  assert.deepEqual(inspectCandidate(repo,base,candidate,[path]).paths,[path]);
  for (const unauthorized of ['src/other.ts','../src/widget.ts','src/auth.ts','src/test.ts','src/config.ts'])
    assert.throws(() => inspectCandidate(repo,base,candidate,[unauthorized]));
  assert.throws(() => inspectCandidate(repo,'HEAD~1',candidate,[path]));
  // Install a symlink mode in the index without Windows symlink privileges.
  const blob = git('rev-parse',`${candidate}:${path}`);
  git('update-index','--cacheinfo',`120000,${blob},${path}`); git('commit','-qm','symlink');
  assert.throws(() => inspectCandidate(repo,candidate,git('rev-parse','HEAD'),[path]));
  git('reset','--hard',candidate);
  writeFileSync(join(repo,'src/new.ts'),'new'); git('add','.'); git('commit','-qm','addition');
  assert.throws(() => inspectCandidate(repo,candidate,git('rev-parse','HEAD'),['src/new.ts']));
});
