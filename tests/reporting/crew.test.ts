import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {reconcileAttempts,archiveAttempts} from '../../src/reporting/attempts.ts';
import {scout} from '../../src/workflows/crew.ts';
import {dashboard} from '../../src/reporting/server.ts';
test('incomplete intents remain blocked; evidence replay cannot silently replace terminal history',t=>{
 const root=mkdtempSync(join(tmpdir(),'nw-crew-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const run=join(root,'toggly-s8786-stdin'),store=join(root,'passports');mkdirSync(run);mkdirSync(store);writeFileSync(join(run,'dispatch-started'),'once\n');
 assert.equal(reconcileAttempts(root)[0].status,'blocked');assert.equal(archiveAttempts(store,root)[0].result,'created');assert.equal(archiveAttempts(store,root)[0].result,'reused');
 writeFileSync(join(run,'repair-receipt.json'),JSON.stringify({passed:false,error:'PRIVATE'}));assert.throws(()=>archiveAttempts(store,root),/Conflicting/);assert.ok(!JSON.stringify(reconcileAttempts(root)).includes('PRIVATE'));
});
test('scout refuses wrong target and incomplete evidence',async()=>{
 const bad=async()=>Response.json({issues:[{key:'wrong'}],paging:{total:1}});await assert.rejects(scout(bad),/identity/);await assert.rejects(scout(async()=>Response.json({issues:[],paging:{total:1}})),/Incomplete/);
});
test('dashboard serves a sanitized report only on known read routes',async t=>{
 const s=dashboard();await new Promise<void>((resolve,reject)=>s.once('error',reject).listen(0,'127.0.0.1',resolve));t.after(()=>new Promise<void>(resolve=>s.close(()=>resolve())));const a=s.address();assert.ok(a&&typeof a==='object');const base=`http://127.0.0.1:${a.port}`;
 assert.equal((await (await fetch(base+'/report.json')).json()).automaticMerge,false);assert.equal((await fetch(base+'/.nightwatch')).status,404);assert.equal((await fetch(base,{method:'POST'})).status,405);
});
