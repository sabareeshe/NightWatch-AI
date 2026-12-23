import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMorning} from '../../src/reporting/render.ts';
const shift={elapsedMs:12,observations:[]};
const attempt={attemptId:'one',issueKey:'<script>',baseSha:'a'.repeat(40),evidenceIds:[],status:'observed' as const};
test('all formats preserve the verification boundary without copying untrusted text',()=>{
 const r=renderMorning(shift,[attempt]);
 assert.equal(JSON.parse(r.json).promotionAuthorized,false);
 for(const text of [r.html,r.markdown]) {assert.match(text,/observed but unverified/); assert.match(text,/not measured/); assert.doesNotMatch(text,/<script>/);}
});
test('invalid attempt status cannot contaminate aggregates',()=>{
 assert.throws(()=>renderMorning(shift,[{...attempt,status:'__proto__' as never}]),/Invalid attempt status/);
});
