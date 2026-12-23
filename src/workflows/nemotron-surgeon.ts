import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {AgentWorkflowRunner,OmegaRuntime,ToolRegistry,defineWorkflow,inputStep,tool,toolStep,outputStep} from '@future-agi/omega-core';

export const surgeonFailures=['credential_unavailable','provider_error','invalid_model_response','proposal_rejected','local_write_failed'] as const;
export class SurgeonFailure extends Error {
 readonly code:typeof surgeonFailures[number];
 constructor(code:typeof surgeonFailures[number]){super(code);this.code=code;}
}
export function parseRepairPlan(text:string){
 let value:unknown;
 try{value=JSON.parse(text.trim().replace(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i,'$1'));}
 catch{throw new SurgeonFailure('invalid_model_response');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw new SurgeonFailure('invalid_model_response');
 const plan=value as Record<string,unknown>;
 if(Object.keys(plan).length!==2||!Object.hasOwn(plan,'extract')||!Object.hasOwn(plan,'scan')||plan.scan!=='two-ended'||(plan.extract!=='slice'&&plan.extract!=='substring'))throw new SurgeonFailure('proposal_rejected');
 return {scan:'two-ended' as const,extract:plan.extract};
}
export const nemotronModel='nvidia/nemotron-3.5-lightning-30b-a3b';
// No shell, filesystem, publisher or network tools are offered to the model.
export async function omegaProposal(source:string,onProposal:(text:string)=>void,transport:typeof fetch=fetch,keyFile=new URL('../../.env.local',import.meta.url)){
 const tools=new ToolRegistry();
 let completed=false, failure:SurgeonFailure|undefined;
 let invoked=false;
 tools.register(tool({name:'propose-replacement',description:'Request one bounded candidate replacement',inputSchema:{},execute:async()=>{
  if(invoked)return {accepted:false};
  invoked=true;
  let stage:SurgeonFailure['code']='credential_unavailable';
  try{
   const key=parseEnv(readFileSync(keyFile,'utf8')).NVIDIA_API_KEY;
   if(!key||!/^[\x21-\x7e]+$/.test(key))throw Error();
   stage='provider_error';
   const response=await transport('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:nemotronModel,messages:[{role:'user',content:'SonarCloud typescript:S8786 flags this TypeScript statement. Choose a linear two-ended scan for boundary double quotes; keep the original guard. Return one JSON object with exactly two fields: scan must be "two-ended"; extract must be "slice" or "substring" for the bounded indices. No code, comments, or extra fields.\n'+source}],temperature:0,max_tokens:128,response_format:{type:'json_object'},chat_template_kwargs:{enable_thinking:false}})});
   if(!response.ok){await response.body?.cancel();throw Error();}
   stage='invalid_model_response';
   const choice=(await response.json()).choices?.[0];
   const text=choice?.message?.content;
   if(typeof text!=='string'||!text.trim()||text.length>4096||choice.finish_reason==='length')throw Error();
   stage='proposal_rejected';
   onProposal(text);completed=true;
   return {accepted:true};
  }catch(error){failure=error instanceof SurgeonFailure?error:new SurgeonFailure(stage);return {accepted:false};}
 }}));
 const workflow=defineWorkflow({id:'nightwatch-nemotron-surgeon',name:'Nemotron Surgeon',steps:[inputStep(),toolStep('propose','propose-replacement',{arguments:{}}),outputStep('done',{inputFrom:'nodes.propose.content'})]}).workflow;
 await new AgentWorkflowRunner({runtime:new OmegaRuntime({tools}),agents:[]}).run(workflow,{input:{}});
 if(!completed)throw failure??new SurgeonFailure('provider_error');
}
