import test from 'node:test'
import assert from 'node:assert/strict'
import { prioritize } from '../../src/policies/prioritize.ts'
const finding={key:'a',rule:'fixture:readability',file:'src/summary.ts',type:'CODE_SMELL',severity:'MINOR',minutes:5}
const allowed=[{file:finding.file,rule:finding.rule,confidence:0.95}]
test('duplicate observations yield one task; conflicting evidence blocks selection',()=>{
  assert.equal(prioritize([finding,finding],allowed,1).queued.length,1)
  assert.equal(prioritize([finding,{...finding,minutes:6}],allowed,1).skipped[0].reason,'conflicting discovery evidence')
})
test('deterministic limit, risk rejection and exact admission',()=>{
  const other={...finding,key:'b',severity:'MAJOR'}
  for (const list of [[finding,other],[other,finding]]) assert.deepEqual(prioritize(list,allowed,1).queued.map(x=>x.key),['b'])
  for (const change of [{type:'VULNERABILITY'},{file:'src/../tests/a.ts'},{severity:'CRITICAL'},{minutes:NaN},{minutes:0},{rule:'unknown'}]) assert.equal(prioritize([{...finding,...change}],allowed,1).queued.length,0)
  assert.equal(prioritize([finding],[{...allowed[0],confidence:NaN}],1).queued.length,0)
  assert.throws(()=>prioritize([],[],Infinity))
})
