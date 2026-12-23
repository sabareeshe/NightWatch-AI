import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAggregate } from '../../src/integrations/tirion/marker.ts';
const ok={schema_version:1,outcome:{status:'completed'},exit_code:0,tools:{calls:1,successes:1,errors:0,denials:0}, permissions:{mode:'fail-on-ask',auto_approved:0,denied:0},approval_bypass:false,sandbox_degraded:false,model_steps:2,effective_model:'gpt-6.2-astra'};
test('accept only bounded successful permission and tool evidence',()=>{
  assert.equal(validateAggregate(ok),true);
  for(const override of [{schema_version:2},{exit_code:1},{outcome:{}},{tools:{...ok.tools,calls:2}},{tools:{...ok.tools,successes:0}},{permissions:{...ok.permissions,auto_approved:1}},{permissions:{...ok.permissions,denied:1}},{approval_bypass:true},{sandbox_degraded:true},{model_steps:4},{effective_model:'other'}]) assert.equal(validateAggregate({...ok,...override}),false);
});
