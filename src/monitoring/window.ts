import {mkdirSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {discoveryCycle} from '../workflows/discovery.ts';
// Observation only: never retry a worker, publish, or allocate provider budget here.
export async function observeWindow(root:string,seconds:number,interval:number,signal:AbortSignal,fixture?:typeof fetch){
 if(!Number.isSafeInteger(seconds)||seconds<1||seconds>21600||!Number.isSafeInteger(interval)||interval<1||interval>600||Math.ceil(seconds/interval)>361)throw Error('Invalid window bounds');
 mkdirSync(root);const start=performance.now(), deadline=AbortSignal.timeout(seconds*1000),stop=AbortSignal.any([deadline,signal]);
 const state={mode:fixture?'fixture':'live-read-only',status:'running',startedAt:new Date().toISOString(),elapsedMs:0,seconds,interval,modelBudget:0,observations:[] as {runId:string;outcome:string}[],failedReads:0};
 const save=()=>{state.elapsedMs=Math.round(performance.now()-start);writeFileSync(join(root,'window.tmp'),JSON.stringify(state));renameSync(join(root,'window.tmp'),join(root,'window.json'));};
 save();let failures=0;
 try{while(!stop.aborted){
  try{const reader:typeof fetch=(u,o)=>(fixture??fetch)(u,{...o,signal:AbortSignal.any([stop,...(o?.signal?[o.signal]:[])])});
   const cycle=await discoveryCycle(join(root,'cycles'),reader,fixture?'fixture':'live');if(!cycle.observation)throw Error('No observation');
   state.observations.push({runId:cycle.runId,outcome:cycle.observation.outcome});failures=0;
   if(cycle.observation.outcome!=='IDLE'){state.status='requires_triage';break;}
  }catch{if(stop.aborted)break;state.failedReads++;if(++failures>=3){state.status='unavailable';break;}}
  save();await sleep(interval*1000*2**failures,undefined,{signal:stop}).catch(e=>{if(!stop.aborted)throw e;});
 }}finally{if(state.status==='running')state.status=signal.aborted?'interrupted':deadline.aborted?'window_elapsed':'failed';save();}
 return state;
}
if(import.meta.main){const [dir,seconds,interval]=process.argv.slice(2);if(!dir||!seconds||!interval)throw Error('Usage: window.ts NEW_DIRECTORY SECONDS INTERVAL_SECONDS');const ctl=new AbortController();const stop=()=>ctl.abort();process.once('SIGINT',stop);process.once('SIGTERM',stop);try{console.log(JSON.stringify(await observeWindow(dir,Number(seconds),Number(interval),ctl.signal)));}finally{process.off('SIGINT',stop);process.off('SIGTERM',stop);}}
