// Read-only Omega discovery cycle. No worker, model, publisher, or candidate credentials.
import { AgentWorkflowRunner, OmegaRuntime, ToolRegistry, defineWorkflow, inputStep, outputStep, tool, toolStep } from '@future-agi/omega-core';
import { mkdirSync, renameSync, readdirSync, realpathSync, writeFileSync, rmdirSync, unlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const project = 'sabareeshe_nightwatch-target';
export async function observeTarget(transport: typeof fetch = fetch) {
  async function get(path: string) {
    const r = await transport(`https://sonarcloud.io/api/${path}`, {redirect:'error', signal:AbortSignal.timeout(20000)});
    if (r.status !== 200) throw Error(`Sonar discovery HTTP ${r.status}`);
    return r.json();
  }
  async function head() {
    const {analyses} = await get(`project_analyses/search?project=${project}&branch=main&ps=1`);
    const a = analyses?.[0];
    if (typeof a?.key !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(a.key) || typeof a.revision !== 'string' || !/^[0-9a-f]{40}$/.test(a.revision)) throw Error('Missing analysis identity');
    return {analysisId:a.key as string, revision:a.revision as string};
  }
  const before = await head();
  const {paging,issues} = await get(`issues/search?componentKeys=${project}&branch=main&resolved=false&ps=1`);
  if (!Number.isSafeInteger(paging?.total) || paging.total<0 || paging.pageIndex!==1 || !Array.isArray(issues) || issues.length!==Math.min(1,paging.total)) throw Error('Incomplete discovery evidence');
  const after = await head();
  if (after.analysisId!==before.analysisId || after.revision!==before.revision) throw Error('Analysis changed during discovery');
  return {project,branch:'main',...before,unresolved:paging.total as number,observedAt:new Date().toISOString(),outcome:paging.total===0?'IDLE':'REQUIRES_TRIAGE'};
}
export async function discoveryCycle(root:string, transport: typeof fetch = fetch, mode:'live'|'fixture'='fixture', beforeReceipt?: (runId:string)=>Promise<void>) {
  const runId=randomUUID(), dir=join(root,runId); mkdirSync(dir,{recursive:true});
  const tools=new ToolRegistry();
  let observation:Awaited<ReturnType<typeof observeTarget>> | undefined;
  tools.register(tool({name:'observe-target',description:'Inspect the authorized target without changing it',inputSchema:{},execute:async()=>{
    observation=await observeTarget(transport); return observation;
  }}));
  const workflow=defineWorkflow({id:'nightwatch-readonly-discovery',name:'Discover target work',steps:[inputStep(),toolStep('discover','observe-target',{arguments:{}}),outputStep('receipt',{inputFrom:'nodes.discover.content'})]}).workflow;
  const runner=new AgentWorkflowRunner({runtime:new OmegaRuntime({tools}),agents:[],onEvent(e){
    if(e.kind==='workflow.checkpointed'){const path=join(dir,'checkpoint.json'); writeFileSync(path+'.tmp',JSON.stringify(e.checkpoint)); renameSync(path+'.tmp',path);}
  }});
  const result=await runner.run(workflow,{input:{runId,mode}});
  const passed=result.status==='succeeded' && observation!==undefined;
  const receipt={runId,mode,status:result.status,observation:passed?observation:null,repairDispatched:false};
  await beforeReceipt?.(runId);
  persistReceipt(dir,receipt);
  if (!passed) throw Error(`Discovery incomplete; see receipt for ${runId}`);
  return receipt;
}
// Cooperating publishers serialize in the trusted run directory. A crash holding
// the lock fails closed; it is never stolen based on process age or PID alone.
function persistReceipt(dir:string,receipt:unknown) {
  const tmp=join(dir,randomUUID()+'.tmp'), final=join(dir,'receipt.json'), lock=join(dir,'receipt.lock');
  const contents=JSON.stringify(receipt)+'\n';
  mkdirSync(lock);
  try {
    try {
      if (readFileSync(final,'utf8')!==contents) throw Error('Conflicting discovery receipt');
      return;
    } catch(error) { if ((error as NodeJS.ErrnoException).code!=='ENOENT') throw error; }
    writeFileSync(tmp,contents,{flag:'wx'});
    try { renameSync(tmp,final); }
    catch(error) { unlinkSync(tmp); throw error; }
  } finally { rmdirSync(lock); }
}
// Reconcile the final checkpoint only. Never re-run discovery or infer success from a partial checkpoint.
export function recoverDiscovery(root:string,runId:string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(runId)) throw Error('Invalid run ID');
  const parent=realpathSync(root);
  const entry=readdirSync(parent,{withFileTypes:true}).find(e=>e.isDirectory()&&e.name===runId);
  if(!entry)throw Error('Unknown run');
  const dir=join(parent,entry.name);
  if(realpathSync(dir)!==dir)throw Error('Unsafe run directory');
  const c=JSON.parse(readFileSync(join(dir,'checkpoint.json'),'utf8'));
  const input=c.state?.input, node=c.state?.nodes?.discover, o=node?.content;
  if (input?.runId!==runId || !['fixture','live'].includes(input.mode) || !Array.isArray(c.nextNodeIds) || c.nextNodeIds.length || !c.completedNodeIds?.includes('receipt') || node?.ok!==true || node.name!=='observe-target' || o?.project!==project || o.branch!=='main' || !Number.isSafeInteger(o.unresolved) || o.unresolved<0 || o.outcome!==(o.unresolved===0?'IDLE':'REQUIRES_TRIAGE') || !/^[a-f0-9]{40}$/.test(o.revision) || !/^[a-zA-Z0-9_-]{1,128}$/.test(o.analysisId??'') || !Number.isFinite(Date.parse(o.observedAt)) || JSON.stringify(c.state.nodes.receipt)!==JSON.stringify(o)) throw Error('Not a completed discovery checkpoint');
  const receipt={runId,mode:input.mode,status:'succeeded',observation:o,repairDispatched:false};
  persistReceipt(dir,receipt); return receipt;
}
if(import.meta.main) console.log(JSON.stringify(process.argv[2]==='--recover' ? recoverDiscovery('.nightwatch/discovery',process.argv[3]??'') : await discoveryCycle('.nightwatch/discovery',fetch,'live')));
