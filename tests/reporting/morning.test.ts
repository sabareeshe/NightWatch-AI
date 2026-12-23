import test from 'node:test';
import assert from 'node:assert/strict';
import {morningReport, type RepairPassport} from '../../src/reporting/morning.ts';
const shift={elapsedMs:8460,observations:[{runId:'one',observation:{outcome:'IDLE'}}]};
const p:RepairPassport={attemptId:'a',issueKey:'issue',baseSha:'a'.repeat(40),status:'observed',evidenceIds:['check']};
test('report distinguishes idle samples, unknown usage and unverified observations',()=>{
 const r=morningReport(shift,[p,{...p,attemptId:'b',status:'blocked',measuredRequests:0}]);
 assert.equal(r.idleSamples,1); assert.equal(r.measuredRequests,0); assert.equal(r.unmeasuredAttempts,1); assert.equal(r.verifiedRepairs,0); assert.equal(r.promotionAuthorized,false);
 assert.equal(morningReport(shift,[p]).measuredRequests,null);
});
test('rejects duplicated receipts and invalid usage',()=>{
 assert.throws(()=>morningReport(shift,[p,p]));
 assert.throws(()=>morningReport(shift,[{...p,measuredRequests:Infinity}]));
 assert.throws(()=>morningReport({...shift,observations:[...shift.observations,...shift.observations]},[]));
});
