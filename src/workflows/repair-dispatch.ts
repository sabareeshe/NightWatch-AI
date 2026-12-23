// Coordinator-only fixed-target effects. The model never chooses a command, checkout or destination.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync,realpathSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {recordsRoot} from '../reporting/attempts.ts';
import {target} from './run-record.ts';
import {omegaProposal,parseRepairPlan,SurgeonFailure,surgeonFailures} from './nemotron-surgeon.ts';

const scripts=resolve(import.meta.dirname,'../../scripts/fencing');
const model='nvidia/nemotron-3.5-lightning-30b-a3b';
const run=join(recordsRoot,'toggly-nemotron');
function canonical(path:string){if(realpathSync(path)!==path)throw Error('Unsafe evidence path');}
function bytes(path:string){canonical(path);const s=lstatSync(path);if(!s.isFile()||s.nlink!==1||s.size>65536)throw Error('Unsafe receipt');return readFileSync(path);}
const digest=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const json=(path:string)=>JSON.parse(bytes(path).toString());
export const worker={
 ready(){const proof=join(run,'fenced-init.ok');return process.platform==='win32' && existsSync(proof) && bytes(proof).toString()===digest(readFileSync(join(scripts,'toggly-s8786-repair.ts'))).toUpperCase();},
 execute(){
  const env={SystemRoot:'C:\\Windows',WINDIR:'C:\\Windows',PATH:dirname(process.execPath)+';C:\\Windows\\System32',TEMP:run,TMP:run};
  const options={cwd:scripts,env,stdio:'pipe' as const,windowsHide:true,maxBuffer:65536,timeout:180000};
  execFileSync('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',['-NoProfile','-NonInteractive','-File',join(scripts,'windows-job-fixture.ps1'),'-Nemotron'],options);
  const receipt=json(join(run,'repair-receipt.json'));if(receipt.passed!==true||receipt.diagnostics?.category!=='completed')throw Error('Worker rejected');
  return {steps:receipt.diagnostics.modelSteps,receipt:digest(bytes(join(run,'repair-receipt.json')))};
 },
 verify(){
  execFileSync(process.execPath,[join(scripts,'toggly-s8786-repair.ts'),'nemotron-verify'],{cwd:scripts,env:{SystemRoot:'C:\\Windows',TEMP:run,TMP:run},timeout:240000,stdio:'pipe',maxBuffer:65536});
  const v=json(join(run,'verification.json'));if(v.testsPassed!==true||v.baseline!==target.base||v.target!==target.path||!Number.isSafeInteger(v.cases)||v.cases<=0)throw Error('Invalid verification');
  return {candidate:v.candidateSha256,cases:v.cases,receipt:digest(bytes(join(run,'verification.json')))};
 }
};
export const directWorker={
 ready(){return process.platform==='win32'&&existsSync(join(run,'trusted-node_modules','vitest','vitest.mjs'))&&existsSync(join(run,'config.sha256'))&&!existsSync(join(run,'repair-receipt.json'));},
 async execute(folder:string){
  const path=join(run,'repo',target.path);
  const {repairPatch}=await import('../../scripts/fencing/toggly-s8786-repair.ts');
  const {search,replace}=repairPatch.operations[0];
  const git='C:\\Program Files\\Git\\cmd\\git.exe';
  const repo=join(run,'repo');
  const opts={cwd:repo,env:{SystemRoot:'C:\\Windows',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL',GIT_OPTIONAL_LOCKS:'0'},encoding:'utf8' as const,timeout:15000};
  const readGit=(...args:string[])=>execFileSync(git,['-c','core.hooksPath=NUL','-c','core.fsmonitor=false',...args],opts);
  if(readGit('rev-parse','HEAD').trim()!==target.base||readGit('remote')||readGit('status','--porcelain=v1','--untracked-files=all','--ignored=matching'))throw Error('Dirty checkout');
  if(digest(bytes(join(repo,'.git','config')))!==bytes(join(run,'config.sha256')).toString())throw Error('Checkout configuration changed');
  const original=bytes(path);if(!original.equals(Buffer.from(readGit('show',`${target.base}:${target.path}`)))||original.toString().split(search).length!==2)throw Error('Unexpected source');
  const checkpoint=join(folder,'accepted-proposal.json');
  const render=(extract:'slice'|'substring')=>replace.replace('revision.slice(start, end)',`revision.${extract}(start, end)`);
  if(!existsSync(checkpoint))await omegaProposal(search,text=>{
   const plan=parseRepairPlan(text);
   // Persist canonical admitted bytes, never raw provider text or the credential.
   try{writeFileSync(checkpoint,JSON.stringify({base:target.base,path:target.path,plan,replacement:render(plan.extract)})+'\n',{flag:'wx',flush:true});}
   catch{throw new SurgeonFailure('local_write_failed');}
  });
  const accepted=json(checkpoint);
  if(accepted.base!==target.base||accepted.path!==target.path||accepted.replacement!==render(parseRepairPlan(JSON.stringify(accepted.plan)).extract))throw new SurgeonFailure('proposal_rejected');
  if(!bytes(path).equals(original))throw Error('Source changed during proposal');
  const receipt=join(run,'repair-receipt.json');
  try{
   writeFileSync(path,original.toString().replace(search,accepted.replacement),{flush:true});
   writeFileSync(receipt,JSON.stringify({passed:true,execution:'omega-nemotron',diagnostics:{modelSteps:1},proposal:digest(bytes(checkpoint))})+'\n',{flag:'wx',flush:true});
  }catch{throw new SurgeonFailure('local_write_failed');}
  return {steps:1,receipt:digest(bytes(receipt))};
 },
 verify():ReturnType<typeof worker.verify>{throw Error('guardian_containment_required');}
};
const decisions=new Set([...surgeonFailures,'guardian_containment_required','admitted','head_changed','not_admitted','discovery_unavailable','sonar_502','fenced_initialization_unverified','assignment_reserved','admission_failed','initialization_failed','dispatch_failed','verification_failed','publication withheld','historical evidence cannot authorize dispatch']);
function readPassport(file:string,expected:string,historical:boolean){
 const v=json(file);if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(v.id)||v.attemptId!==expected||digest(JSON.stringify([target,model,historical,v.id]))!==expected||v.base!==target.base||v.issue!==target.issue||v.path!==target.path||v.repository!==target.repository||!decisions.has(v.reason)||!['blocked','quarantined',historical?'fixture verified':'candidate verified'].includes(v.status))throw Error('Conflicting repair passport');
 // Public replay must never return arbitrary fields from a file on disk.
 const bounded=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max?n:null;
 const hash=(h:unknown)=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h)?h:null;
 const final=join(dirname(file),'guardian-final.json');
 if(!historical&&v.status==='blocked'&&v.reason==='guardian_containment_required'&&existsSync(final)){
  const f=json(final), proof=join(run,'verification.json'), g=json(proof);
  if(f.attemptId!==expected||f.workerReceipt!==v.workerReceipt||!hash(f.workerReceipt)||f.workerReceipt!==digest(bytes(join(run,'repair-receipt.json')))||f.guardianReceipt!==digest(bytes(proof))||f.candidateFileSha256!==g.candidateSha256||!hash(g.candidateSha256)||g.testsPassed!==true||g.baseline!==target.base||g.target!==target.path||f.normalizationCases!==g.cases)throw Error('Conflicting Guardian final receipt');
  Object.assign(v,{status:'candidate verified',reason:'publication withheld',guardianReceipt:f.guardianReceipt,candidateFileSha256:g.candidateSha256,normalizationCases:g.cases});
 }
 const verified=v.reason==='publication withheld'&&Boolean(hash(v.guardianReceipt)&&hash(v.candidateFileSha256));
 return {schema:1,attemptId:expected,id:v.id,...target,evidence:historical?'historical fixture':'live',rule:'typescript:S8786',issueDescription:'Trim boundary quotes without changing revision normalization',severity:null,configuredModel:model,modelUsed:v.modelUsed===model?model:null,supervisor:'Omega',agent:v.agent==='Nemotron'?'Nemotron':'Tirion',status:v.status,reason:v.reason,workerReceipt:hash(v.workerReceipt),guardianReceipt:hash(v.guardianReceipt),modelSteps:bounded(v.modelSteps,3),candidateFileSha256:hash(v.candidateFileSha256),tests:verified?'trusted Vitest passed':'not run',securityChecks:verified?'exact admitted tree verified':'not run',normalizationCases:bounded(v.normalizationCases,1000000),elapsedMs:bounded(v.elapsedMs,Number.MAX_SAFE_INTEGER),pr:null,sonarResolution:'not verified',automaticMerge:false};
}
export function listSupervisedPassports(root=recordsRoot){const dir=join(root,'supervised-repairs');if(!existsSync(dir))return [];canonical(dir);return readdirSync(dir).filter(n=>/^[a-f0-9]{64}$/.test(n)).sort().flatMap(n=>{const f=join(dir,n,'passport.json');return existsSync(f)?[readPassport(f,n,false)]:[];});}
export type Admission='admitted'|'head_changed'|'not_admitted'|'discovery_unavailable'|'sonar_502';
// The only injected effects are for offline tests; production CLI has no override flags.
export async function repairAttempt(id:string,admit:()=>Promise<Admission>, root=recordsRoot, effects: typeof worker | typeof directWorker=worker, historical=false, previousId?:string){
 if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id))throw Error('Invalid attempt id');
 canonical(root);const dir=join(root,historical?'historical-repairs':'supervised-repairs');mkdirSync(dir,{recursive:true});canonical(dir);
 const attemptId=digest(JSON.stringify([target,model,historical,id])), folder=join(dir,attemptId),started=Date.now();
 const output={schema:1,attemptId,id,...target,evidence:historical?'historical fixture':'live',rule:'typescript:S8786',issueDescription:'Trim boundary quotes without changing revision normalization',severity:null,configuredModel:model,modelUsed:null as string|null,supervisor:'Omega',agent:effects===directWorker?'Nemotron':'Tirion',status:'blocked',reason:'discovery_unavailable',workerReceipt:null as string|null,guardianReceipt:null as string|null,modelSteps:null as number|null,candidateFileSha256:null as string|null,tests:'not run',securityChecks:'not run',normalizationCases:null as number|null,elapsedMs:0,pr:null,sonarResolution:'not verified',automaticMerge:false};
 const file=join(folder,'passport.json');
 try{mkdirSync(folder);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;canonical(folder);if(existsSync(file))return readPassport(file,attemptId,historical);return {...output,status:'quarantined',reason:'unfinished attempt; reconcile before retry'};}
 const finish=(status:string,reason:string)=>{Object.assign(output,{status,reason,elapsedMs:Date.now()-started});const temp=join(folder,'passport.tmp');writeFileSync(temp,JSON.stringify(output)+'\n',{flag:'wx',flush:true});renameSync(temp,file);return output;};
 let stage='admission';
 try{
  const admission=await admit();if(admission!=='admitted')return finish('blocked',admission);
  if(historical && (effects===worker || effects===directWorker))return finish('blocked','historical evidence cannot authorize dispatch');
  stage='initialization';if(!effects.ready())return finish('blocked','fenced_initialization_unverified');
  // One reservation per immutable assignment, across caller-supplied run IDs. Never expire by age.
  const assignment=join(dir,'assignment.intent');
  let reservation=assignment;
  if(previousId!==undefined){
   if(historical||effects!==directWorker||! /^[a-z0-9][a-z0-9-]{0,47}$/.test(previousId)||previousId===id)return finish('blocked','assignment_reserved');
   const prior=digest(JSON.stringify([target,model,false,previousId]));
   const p=readPassport(join(dir,prior,'passport.json'),prior,false);
   if(p.agent!=='Nemotron'||p.status!=='quarantined'||p.workerReceipt||existsSync(join(dir,prior,'accepted-proposal.json')))return finish('blocked','assignment_reserved');
   const retry=join(dir,'assignment.retry.intent');
   if(p.reason==='dispatch_failed'&&bytes(assignment).toString()===prior+'\n')reservation=retry;
   else if(p.reason==='proposal_rejected'&&existsSync(retry)&&bytes(retry).toString()===prior+'\n')reservation=join(dir,'assignment.structured-retry.intent');
   else return finish('blocked','assignment_reserved');
  }
  try{writeFileSync(reservation,attemptId+'\n',{flag:'wx',flush:true});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')return finish('blocked','assignment_reserved');throw e;}
  stage='dispatch';const w=await effects.execute(folder);if(!/^[a-f0-9]{64}$/.test(w.receipt)||!Number.isInteger(w.steps)||w.steps<1||w.steps>3)throw Error('Invalid worker receipt');
  Object.assign(output,{modelUsed:model,workerReceipt:w.receipt,modelSteps:w.steps});
  stage='verification';const v=effects.verify();if(!/^[a-f0-9]{64}$/.test(v.candidate)||!/^[a-f0-9]{64}$/.test(v.receipt)||!Number.isSafeInteger(v.cases)||v.cases<1)throw Error('Invalid guardian receipt');
  Object.assign(output,{candidateFileSha256:v.candidate,guardianReceipt:v.receipt,tests:'trusted Vitest passed',securityChecks:'exact admitted tree verified',normalizationCases:v.cases});
  return finish(historical?'fixture verified':'candidate verified','publication withheld');
 }catch(error){return finish(stage==='dispatch'?'quarantined':'blocked',stage==='dispatch'&&error instanceof SurgeonFailure&&surgeonFailures.includes(error.code)?error.code:stage==='verification'&&effects===directWorker?'guardian_containment_required':stage+'_failed');}
}
