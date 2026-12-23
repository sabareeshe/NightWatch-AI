import assert from 'node:assert/strict';
import test from 'node:test';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,existsSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {recoverDiscovery} from '../../src/workflows/discovery.ts';
test('SIGKILL after final discovery checkpoint: reconcile once without network or worker',async t=>{
 const root=mkdtempSync(join(tmpdir(),'nw-final-')); const child=fork(new URL('./discovery-child.ts',import.meta.url),[],{cwd:root,silent:true,execArgv:[]}); const exit=once(child,'exit');
 t.after(async()=>{if(child.exitCode===null && child.signalCode===null) child.kill('SIGKILL'); await exit; rmSync(root,{recursive:true,force:true});});
 const [id]=await Promise.race([once(child,'message',{signal:AbortSignal.timeout(30000)}),exit.then(()=>{throw Error('Early exit');})]);
 assert.ok(child.kill('SIGKILL')); const [code,signal]=await exit; assert.ok(signal==='SIGKILL'||code!==0);
 const path=join(root,id,'receipt.json'); assert.equal(existsSync(path),false);
 const r=recoverDiscovery(root,id); assert.equal(r.mode,'fixture'); assert.equal(r.observation.outcome,'IDLE'); assert.equal(r.repairDispatched,false);
 assert.deepEqual(recoverDiscovery(root,id),r); assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),r);
 writeFileSync(path,'conflict'); assert.throws(()=>recoverDiscovery(root,id)); assert.equal(readFileSync(path,'utf8'),'conflict');
});
