// Recipe 39 reduced to two deterministic tool steps. No model or remote effects.
import { appendFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AgentWorkflowRunner, OmegaRuntime, ToolRegistry, defineWorkflow, inputStep, outputStep, tool, toolStep } from '@future-agi/omega-core';

export function checkpointFixture(dir: string, interruptible = false) {
  const tools = new ToolRegistry();
  for (const name of ['charge', 'book']) {
    tools.register(tool({ name, description: `Fixture ${name}`, inputSchema: { order: 'string' },
      execute: async ({ order }) => {
        appendFileSync(join(dir, 'calls.jsonl'), JSON.stringify([name, order]) + '\n');
        if (name === 'book' && interruptible) {
          process.send?.('booking-started');
          await new Promise(() => setInterval(() => {}, 60_000));
        }
        return { receipt: `${name}-${order}` };
      },
    }));
  }
  const workflow = defineWorkflow({ id: 'checkpoint-fixture', name: 'Checkpoint fixture', steps: [
    inputStep(), ...['charge', 'book'].map(name => toolStep(name, name, { arguments: { order: '{{input.order}}' } })),
    outputStep('final', { inputFrom: 'nodes.book.content' }),
  ] }).workflow;
  const path = join(dir, 'checkpoint.json');
  const runner = new AgentWorkflowRunner({ runtime: new OmegaRuntime({ tools }), agents: [], onEvent(event) {
    if (event.kind !== 'workflow.checkpointed') return;
    writeFileSync(path + '.tmp', JSON.stringify(event.checkpoint));
    renameSync(path + '.tmp', path);
  } });
  const read = () => JSON.parse(readFileSync(path, 'utf8'));
  return { read, run: () => runner.run(workflow, { input: { order: 'fixture-01' } }), resume: () => {
    const checkpoint = read();
    return runner.resume(workflow, { input: checkpoint.state.input }, { checkpoint });
  } };
}

if (import.meta.main && process.argv[2] === '--interruptible') {
  await checkpointFixture(process.argv[3], true).run();
}
