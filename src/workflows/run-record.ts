import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,realpathSync,mkdirSync,readdirSync,readFileSync,renameSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
export const target={repository:'sabareeshe/nightwatch-toggly-target',base:'8275a6c8f7466553215e1623155074b890a66a4e',issue:'AaKToqDTcw2ZqsRfJFjF',path:'src/client/store.ts'} as const;
const reasons=['registry_unavailable','head_changed','not_admitted','discovery_unavailable'] as const;
export type Reason=typeof reasons[number];
function record(id:string,reason:Reason){
 if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)||!reasons.includes(reason))throw Error('Invalid run');
 const attemptId=createHash('sha256').update(JSON.stringify([target,id])).digest('hex');
 return {schema:1,id,attemptId,...target,reason,status:'blocked',roles:{Scout:reason==='registry_unavailable'?'admitted':reason,Surgeon:'not dispatched',Guardian:'no candidate',Reporter:'blocked passport'},candidate:null,tests:null,securityChecks:null,pr:null,analysis:null,modelUsed:null,measuredRequests:0,externalEffects:0,automaticMerge:false};
}
function canonical(path:string){if(realpathSync(path)!==path)throw Error('Unsafe record location');}
function load(dir:string,name:string){const path=join(dir,name);canonical(path);const s=lstatSync(path);if(!s.isFile()||s.size>8192)throw Error('Invalid run record');const raw=readFileSync(path,'utf8');const v=JSON.parse(raw);const safe=record(v.id,v.reason);if(name!==safe.attemptId+'.json'||raw!==JSON.stringify(safe)+'\n')throw Error('Conflicting run evidence');return safe;}
export function listRuns(root:string){const dir=join(root,'runs');try{canonical(dir);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return [];throw e;}return readdirSync(dir).filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).sort().map(n=>load(dir,n));}
export function saveBlocked(root:string,id:string,reason:Reason){canonical(root);const v=record(id,reason),dir=join(root,'runs');mkdirSync(dir,{recursive:true});canonical(dir);const name=v.attemptId+'.json',path=join(dir,name),temp=join(dir,randomUUID()+'.tmp');const lock=path+'.lock';mkdirSync(lock);try{try{const old=load(dir,name);if(old.reason!==reason)throw Error('Run conflict; reconcile before retry');return old;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}writeFileSync(temp,JSON.stringify(v)+'\n',{flag:'wx'});renameSync(temp,path);return load(dir,name);}finally{rmdirSync(lock);}}
