import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectPullRequest } from '../../src/integrations/sonarqube/pr.ts'
const repo={full_name:'sabareeshe/nightwatch-target'},base='a'.repeat(40),head='b'.repeat(40),project='sabareeshe_nightwatch-target'
const p={number:1,state:'open',base:{ref:'main',repo,sha:base},head:{repo,sha:head}}
const c={id:42,name:'SonarCloud Code Analysis',app:{id:12526,slug:'sonarqubecloud'},head_sha:head,status:'completed',conclusion:'success',details_url:`https://sonarcloud.io/dashboard?id=${project}&pullRequest=1`}
const checks={total_count:1,check_runs:[c]},fixed={paging:{total:1},issues:[{key:'I',project,issueStatus:'FIXED'}]},empty={paging:{total:0},issues:[]}
async function probe(changes:Record<number,unknown>={}) {
  const rows=Object.assign([p,checks,fixed,empty,checks,p],changes); let n=0
  return inspectPullRequest(1,base,head,'I',async(url,init)=>{assert.equal(init?.redirect,'error'); if([2,3].includes(n)) assert.equal(new URL(String(url)).searchParams.get('pullRequest'),'1'); return Response.json(rows[n++])})
}
test('a successful check and FIXED row are observations, not an analysis-bound fix',async()=>{
  for (const fields of [{issueStatus:'FIXED'},{status:'CLOSED',resolution:'FIXED'}]) {
    const receipt=await probe({2:{...fixed,issues:[{key:'I',project,...fields}]}})
    assert.equal(receipt.observedFixedIssue,'I')
    assert.equal(receipt.analysisBoundResolution,false)
    assert.equal(receipt.promotionAuthorized,false)
    assert.ok(!('fixedIssue' in receipt))
  }
})
test('rejects malformed or conflicting evidence',async()=>{
  for (const fields of [{issueStatus:'FIXED',resolution:'WONTFIX'},{issueStatus:'FIXED',status:'OPEN'},{status:'CLOSED',resolution:'REMOVED'},{issueStatus:null,status:'CLOSED',resolution:'FIXED'}]) {
    await assert.rejects(probe({2:{...fixed,issues:[{key:'I',project,...fields}]}}),/does not explicitly report FIXED/)
  }
  await assert.rejects(probe({2:{...fixed,issues:{0:fixed.issues[0],length:1}}}),/Missing or ambiguous selected issue/)
  for (const details_url of [c.details_url+'#main',c.details_url.replace('https://','https://other@')]) {
    await assert.rejects(probe({1:{...checks,check_runs:[{...c,details_url}]}}),/not bound to target PR/)
  }
})
test('rejects stale, missing, ambiguous and main-only evidence',async()=>{
  for(const change of [{0:{...p,head:{...p.head,sha:base}}},{1:{...checks,check_runs:[{...c,details_url:c.details_url.replace('pullRequest=1','branch=main')}]}},{2:empty},{2:{...fixed,issues:[{key:'I',project,issueStatus:'ACCEPTED'}]}},{3:fixed},{4:{...checks,check_runs:[{...c,id:50}]}},{5:{...p,state:'closed'}}]) await assert.rejects(probe(change))
})
