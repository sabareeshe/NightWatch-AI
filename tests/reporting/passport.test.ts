import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {persistPassport} from '../../src/reporting/passport.ts';
test('replays identical passports without overwriting conflicts or reclaiming locks',t=>{
 const root=mkdtempSync(join(tmpdir(),'nw-passport-')); t.after(()=>rmSync(root,{recursive:true,force:true}));
 const p={attemptId:'attempt',issueKey:'issue',baseSha:'a'.repeat(40),status:'blocked' as const,evidenceIds:[]};
 assert.equal(persistPassport(root,p),'created'); assert.equal(persistPassport(root,p),'reused');
 assert.throws(()=>persistPassport(root,{...p,status:'rejected'}),/Conflicting/);
 assert.deepEqual(JSON.parse(readFileSync(join(root,'attempt.json'),'utf8')),p);
 for (const attemptId of ['../escape','ATTEMPT','nul','com1','lpt9']) assert.throws(()=>persistPassport(root,{...p,attemptId}),/identifiers/);
 mkdirSync(join(root,'attempt.lock')); assert.throws(()=>persistPassport(root,p),{code:'EEXIST'});
});
