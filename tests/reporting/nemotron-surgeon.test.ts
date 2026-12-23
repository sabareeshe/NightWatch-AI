import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {omegaProposal,parseRepairPlan} from '../../src/workflows/nemotron-surgeon.ts';

test('structured plan allows formatting and equivalent extraction, not executable payloads',()=>{
 assert.deepEqual(parseRepairPlan('```json\n{ "extract": "substring", "scan": "two-ended" }\n```'),{scan:'two-ended',extract:'substring'});
 assert.equal(parseRepairPlan('{"scan":"two-ended","extract":"slice"}').extract,'slice');
 assert.throws(()=>parseRepairPlan('{"scan":"two-ended","extract":"slice","code":"anything"}'),/proposal_rejected/);
 assert.throws(()=>parseRepairPlan('revision.slice(0)'),/invalid_model_response/);
});

test('Omega executes one scoped inference with a fixture credential',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'nw-surgeon-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'dummy.env');writeFileSync(file,'NVIDIA_API_KEY=dummy-key');
 let calls=0,received='';
 await omegaProposal('one source statement',text=>{received=text;},async (url,options)=>{
  calls++;assert.equal(url,'https://integrate.api.nvidia.com/v1/chat/completions');assert.equal(options?.redirect,'error');assert.equal(new Headers(options?.headers).get('Authorization'),'Bearer dummy-key');assert.doesNotMatch(String(options?.body),/dummy-key/);return Response.json({choices:[{message:{content:'candidate'}}]});
 },pathToFileURL(file));
 assert.equal(received,'candidate');assert.equal(calls,1);
 for(const [reply,reason] of [[()=>new Response('private marker',{status:429}),'provider_error'],[()=>new Response('not JSON'),'invalid_model_response'],[()=>Response.json({choices:[{finish_reason:'length',message:{content:'truncated'}}]}),'invalid_model_response']] as const){
  await assert.rejects(omegaProposal('fixed statement',()=>assert.fail('proposal must not be accepted'),async()=>reply(),pathToFileURL(file)),{message:reason});
 }
 await assert.rejects(omegaProposal('fixed statement',()=>{throw Error('private marker');},async()=>Response.json({choices:[{message:{content:'candidate'}}]}),pathToFileURL(file)),/proposal_rejected/);
});
