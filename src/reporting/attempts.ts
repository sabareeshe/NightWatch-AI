// Reconcile fixed operator-owned attempts. A dispatch marker alone is never a completed repair.
import {lstatSync,readFileSync,realpathSync,mkdirSync,renameSync,rmdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {persistPassport} from './passport.ts';
export const recordsRoot=resolve(import.meta.dirname,'../../.nightwatch');
const attempts=['candidate','instrumented','stdin','supervisor-diagnostic'] as const;
function bytes(root:string,rel:string){
 const path=join(root,rel);
 try{const s=lstatSync(path);if(!s.isFile()||s.size>65536||realpathSync(path)!==path)throw Error('Unsafe evidence');return readFileSync(path);}
 catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}
}
export function reconcileAttempts(root=recordsRoot){
 return attempts.flatMap(label=>{
  const attemptId='toggly-s8786-'+label;
  const intent=bytes(root,attemptId+'/dispatch-started');
  const terminal=bytes(root,attemptId+'/repair-receipt.json');
  if(!intent&&!terminal)return [];
  if(intent && intent.toString()!=='once\n')throw Error('Invalid dispatch marker');
  const r=terminal?JSON.parse(terminal.toString()):null;
  if(terminal && typeof r?.passed!=='boolean')throw Error('Invalid repair receipt');
  const status=!terminal?'blocked' as const:r.passed?'observed' as const:'rejected' as const;
  const evidenceIds=[intent,terminal].filter((b):b is Buffer=>!!b).map(b=>createHash('sha256').update(b).digest('hex'));
  const passport={attemptId,issueKey:'AaKToqDTcw2ZqsRfJFjF',baseSha:'8275a6c8f7466553215e1623155074b890a66a4e',status,evidenceIds};
  return [{...passport,repository:'sabareeshe/nightwatch-toggly-target',issue:'S8786: trim quotes at revision boundaries',severity:null,agent:'Surgeon',configuredModel:'gpt-6.2-astra',authorizedPath:'src/client/store.ts',rationale:'Preserve revision normalization without regex backtracking',candidateSha:null,testResults:null,securityChecks:null,sonarVerification:null,pr:null,elapsedMs:null,modelSteps:Number.isSafeInteger(r?.diagnostics?.modelSteps)&&r.diagnostics.modelSteps>=0?r.diagnostics.modelSteps:null,reason:status==='blocked'?'No terminal receipt; reconcile before retry':status==='rejected'?'Worker did not complete':'Independent verification required',promotionAuthorized:false}];
 });
}
export function archiveAttempts(directory:string,root=recordsRoot){return reconcileAttempts(root).map(p=>{
 const result=persistPassport(directory,{attemptId:p.attemptId,issueKey:p.issueKey,baseSha:p.baseSha,status:p.status,evidenceIds:p.evidenceIds});
 const file=join(directory,p.attemptId+'.details.json'),lock=file+'.lock',text=JSON.stringify(p)+'\n';
 mkdirSync(lock);
 try {
  const existing=bytes(directory,p.attemptId+'.details.json');
  if(existing){if(existing.toString()!==text)throw Error('Conflicting passport detail');}
  else {const staged=join(lock,'record.tmp');writeFileSync(staged,text,{flag:'wx'});renameSync(staged,file);}
 }finally{rmdirSync(lock);}
 return {attempt:p.attemptId,result};
});}
