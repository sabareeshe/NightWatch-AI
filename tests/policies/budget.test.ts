import test from 'node:test'
import assert from 'node:assert/strict'
import { admitAttempt } from '../../src/policies/budget.ts'
const old = {attempt:'first',ceiling:7}, next = {attempt:'second',ceiling:4}
test('unreconciled attempts keep their full reservation across restart',()=>{
  assert.equal(admitAttempt(10,[old],next),false)
  assert.equal(admitAttempt(11,[old],next),true)
  assert.equal(admitAttempt(10,[{...old,measured:6}],next),true)
})
test('never admit an unbounded, duplicate or self-certified attempt',()=>{
  for(const n of [0,-1,Infinity,NaN,1.5,Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>admitAttempt(10,[],{...next,ceiling:n}))
  assert.throws(()=>admitAttempt(10,[old],old))
  assert.throws(()=>admitAttempt(10,[],{...next,measured:0}))
  assert.throws(()=>admitAttempt(10,[{...old,measured:8}],next))
})
