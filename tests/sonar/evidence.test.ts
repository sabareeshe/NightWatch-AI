import test from 'node:test'
import assert from 'node:assert/strict'
import {sonarClient,verifyEvidence} from '../../src/integrations/sonarqube/index.ts'
const target = {project:'demo',branch:'work/item',sha:'b'.repeat(40),taskId:'task2'}
const head = {analyses:[{key:'a2',revision:target.sha}]}
const pages = [ {task:{id:'task2',componentKey:'demo',analysisId:'a2',status:'SUCCESS',type:'REPORT'}},head,{projectStatus:{status:'OK'}},{issues:[],paging:{total:0,pageIndex:1}},{issues:[{key:'I',project:'demo',issueStatus:'FIXED'}],paging:{total:1}},head ]
function capture(responses: unknown[]) {
  const queue = responses.slice()
  return sonarClient('test-token','EU',async (url, init) => {
    assert.equal(new URL(String(url)).origin,'https://sonarcloud.io'); assert.equal(init?.redirect,'error');assert.equal(init?.method,'GET')
    return Response.json(queue.shift())
  })(target,'I')
}
test('bounded read-only capture and deterministic replay',async () => {
  const after = await capture(pages)
  const before = {...after,sha:'a'.repeat(40),taskId:'task1',analysisId:'a1',issues:['I'],fixedIssue:undefined}
  assert.deepEqual(verifyEvidence(before,after,target,'I'),{...target,analysisId:'a2',gate:'OK',removedIssue:'I'})
  for (const bad of [{issues:['new']},{sha:before.sha},{branch:'main'},{fixedIssue:undefined},{taskId:'other'}]) assert.throws(()=>verifyEvidence(before,{...after,...bad},target,'I'))
})
for (const [label,index,replacement] of [
  ['incomplete task',0,{task:{status:'PENDING'}}],['wrong SHA',1,{analyses:[]}],['red gate',2,{projectStatus:{status:'ERROR'}}],['truncated issues',3,{issues:[],paging:{pageIndex:1,total:501}}],['accepted not fixed',4,{issues:[{key:'I',project:'demo',issueStatus:'ACCEPTED'}],paging:{total:1}}],['branch changed',5,{analyses:[]}]
] as const) test(label,async()=>{const data:unknown[]=pages.slice();data[index]=replacement;await assert.rejects(capture(data))})
test('HTTP errors and missing credentials cannot produce a snapshot',async()=>{
  assert.throws(()=>sonarClient(''))
  await assert.rejects(sonarClient('test','US',async()=>new Response('private diagnostic',{status:403}))(target),/^Error: Sonar read failed \(403\)$/)
})
