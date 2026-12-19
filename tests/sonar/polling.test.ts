import test from 'node:test'
import assert from 'node:assert/strict'
import {sonarClient} from '../../src/integrations/sonarqube/index.ts'
const target={taskId:'t',project:'app',branch:'main',sha:'c'.repeat(40)}
const task=(status:string)=>({task:{id:'t',type:'REPORT',componentKey:'app',analysisId:'analysis',status}})
function page(p:number,total:number,keys:number[]) {return {paging:{pageIndex:p,total},issues:keys.map(key=>({key:String(key),project:'app'}))}}
const first = page(1,501,Array.from({length:500},(_,i)=>i))
const last = page(2,501,[500])
function harness(ce:unknown[],pages:unknown[]=[first,last]) {
  let time=0,ceCalls=0
  const waits:number[]=[], requested:string[]=[]
  const capture=sonarClient('fixture','EU',async(url)=>{
    const u=new URL(String(url)); let data:unknown
    if(u.pathname.endsWith('ce/task')) { ceCalls++; data=ce.length===1?ce[0]:ce.shift() }
    else if(u.pathname.endsWith('issues/search')) {requested.push(u.searchParams.get('p')!);data=pages.shift()}
    else if(u.pathname.endsWith('project_status')) data={projectStatus:{status:'OK'}}
    else data={analyses:[{key:'analysis',revision:target.sha}]}
    if(data instanceof Error)throw data
    return data instanceof Response? data.clone() : Response.json(data)
  },{now:()=>time,wait:async(ms)=>{waits.push(ms);time+=ms}})
  return {run:()=>capture(target),waits,requested,count:()=>ceCalls}
}
test('transient errors and pending states converge on two complete pages',async()=>{
  const h=harness([new TypeError('network'),new Response(null,{status:503,headers:{'Retry-After':'3'}}),task('PENDING'),task('IN_PROGRESS'),task('SUCCESS')]);const result=await h.run()
  assert.equal(result.issues.length,501);assert.deepEqual(h.requested,['1','2']);assert.deepEqual(h.waits,[1000,3000,5000,5000])
})
for(const [label,status,count] of [['auth',401,1],['forbidden',403,1],['transient cap',503,3]] as const) test(label,async()=>{
  const h=harness([new Response(null,{status})]);await assert.rejects(h.run());assert.equal(h.count(),count)
})
test('terminal CE failure, poll limit and retry deadline',async()=>{
  const failed=harness([task('FAILED')]);await assert.rejects(failed.run());assert.equal(failed.count(),1)
  const pending=harness([task('PENDING')]);await assert.rejects(pending.run(),/polling limit/);assert.equal(pending.count(),30)
  const timeout=harness([new Response(null,{status:429,headers:{'Retry-After':'181'}})]);await assert.rejects(timeout.run(),/timed out/);assert.equal(timeout.count(),1)
})
for(const [label,pages] of Object.entries({duplicate:[first,page(2,501,[0])],changed:[first,page(2,502,[500,501])],skipped:[first,page(3,501,[500])],oversized:[page(1,10001,[])],truncated:[first,page(2,501,[])]}))test(label,async()=>{await assert.rejects(harness([task('SUCCESS')],pages).run())})
