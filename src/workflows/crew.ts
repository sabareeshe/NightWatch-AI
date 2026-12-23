// Fixed-target, read-only coordinator until the fenced worker passes startup and orphaned intents are reconciled.
import {mkdirSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {archiveAttempts,recordsRoot,reconcileAttempts} from '../reporting/attempts.ts';
import {listRuns,saveBlocked,target,type Reason} from './run-record.ts';
import {directWorker,repairAttempt,type Admission} from './repair-dispatch.ts';
import {prioritize} from '../policies/prioritize.ts';
const project='sabareeshe_nightwatch-toggly-target', file='src/client/store.ts', rule='typescript:S8786',issue='AaKToqDTcw2ZqsRfJFjF';
export async function scout(transport:typeof fetch=fetch, sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))){
 const url=new URL('https://sonarcloud.io/api/issues/search');url.search=new URLSearchParams({componentKeys:project,issues:issue,branch:'main',resolved:'false',ps:'2'}).toString();
 let r:Response;
 for(let n=0;;n++){
  r=await transport(url,{redirect:'error',signal:AbortSignal.timeout(10000)});
  if(r.status!==502)break;
  await r.body?.cancel();
  if(n===2)throw Error('SonarCloud HTTP 502 after 3 requests');
  await sleep(250*2**n);
 }
 if(!r.ok)throw Error('Discovery unavailable');
 const data=await r.json();if(!Array.isArray(data.issues)||data.paging?.total!==data.issues.length||data.issues.length>1)throw Error('Incomplete issue inventory');
 const findings=data.issues.map((i:any)=>{if(i.key!==issue||i.component!==project+':'+file||i.rule!==rule)throw Error('Finding identity mismatch');return {key:issue,rule,file,type:i.type,severity:i.severity,minutes:/^\d{1,2}min$/.test(i.effort)?Number.parseInt(i.effort):NaN};});
 return prioritize(findings,[{rule,file,confidence:1}],1);
}
export async function liveAdmission(transport:typeof fetch=fetch):Promise<Admission>{
 const head=async()=>{const r=await transport('https://api.github.com/repos/'+target.repository+'/commits/main',{redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Head unavailable');const sha=(await r.json()).sha;if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha))throw Error('Invalid head');return sha;};
 try{if(await head()!==target.base)return 'head_changed';const s=await scout(transport);return await head()!==target.base?'head_changed':s.queued.some(x=>x.key===target.issue)?'admitted':'not_admitted';}catch(e){return e instanceof Error&&e.message==='SonarCloud HTTP 502 after 3 requests'?'sonar_502':'discovery_unavailable';}
}
export async function blockedRun(id:string,root=recordsRoot,transport:typeof fetch=fetch){
 if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id))throw Error('Invalid run id');
 const existing=listRuns(root).find(r=>r.id===id);if(existing)return existing;
 const admission=await liveAdmission(transport);const reason:Reason=admission==='admitted'?'registry_unavailable':admission==='sonar_502'?'discovery_unavailable':admission;
 return saveBlocked(root,id,reason);
}
export async function crew(live=false){
 const dir=join(recordsRoot,'crew-passports');mkdirSync(dir,{recursive:true});if(realpathSync(dir)!==dir)throw Error('Unsafe passport directory');
 const selection=live?await scout():null;
 const assignments=selection?.queued.map(q=>({issue:q.key,agent:'Surgeon',status:'blocked',reason:'Fenced worker registry unavailable'}))??[];
 const attempts=reconcileAttempts();
 const guardian=attempts.map(a=>({attempt:a.attemptId,decision:'withhold',reason:a.reason}));
 const published=archiveAttempts(dir);
 return {mode:live?'read-only discovery':'local reconciliation',selection,assignments,guardian,reporter:published,externalWrites:false};
}
if(import.meta.main){const args=process.argv.slice(2);if(args.length===3&&args[0]==='--repair-retry')console.log(JSON.stringify(await repairAttempt(args[1],liveAdmission,recordsRoot,directWorker,false,args[2]),null,2));else if(args.length===2&&['--repair','--repair-tirion'].includes(args[0]))console.log(JSON.stringify(await repairAttempt(args[1],liveAdmission,recordsRoot,args[0]==='--repair'?directWorker:undefined),null,2));else if(args.length===2&&args[0]==='--run')console.log(JSON.stringify(await blockedRun(args[1]),null,2));else {if(args.length>1||args.length===1&&args[0]!=='--live')throw Error('Usage: crew.ts [--live | --run RUN_ID | --repair RUN_ID]');console.log(JSON.stringify(await crew(args.length===1),null,2));}}
