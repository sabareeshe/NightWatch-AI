// Fixed fixture only: no target, configurable command, model, or network.
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname,join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { realpath,readdir } from 'node:fs/promises';
import { FileSubagentSessionStore, LocalSandbox, SubagentSupervisor, createShellSubagentProfile } from '@future-agi/omega-core';

const parent=await realpath(tmpdir());
const entry=(await readdir(parent,{withFileTypes:true})).find(e=>e.isDirectory()&&/^nightwatch-fencing-[0-9a-f-]{36}$/i.test(e.name)&&join(parent,e.name)===process.argv[2]);
if(!entry)throw Error('Unknown fixture directory');
const dir=await realpath(join(parent,entry.name));
if(dirname(dir)!==parent||dir!==resolve(parent,entry.name))throw Error('Unsafe fixture directory');
const input = 'inspect synthetic input';
const worker = `
let input = ''; for await (const chunk of process.stdin) input += chunk;
if (input.trim() !== 'inspect synthetic input') process.exit(70);
console.log('accepted ' + process.pid);
setTimeout(() => process.exit(71), 60000);
`;

async function supervise() {
  const root = join(dir, 'worker');
  await mkdir(root);
  const sandbox = new LocalSandbox({ mode: 'local', root, inheritEnv: false, maxOutputBytes: 2048 });
  const supervisor = new SubagentSupervisor({ store: new FileSubagentSessionStore(join(dir, 'sessions.json')) });
  try {
    let stdout = '';
    const profile = createShellSubagentProfile({ id: 'windows-job-proof', name: 'Synthetic stdin inspector',
      command: process.execPath, args: ['--permission', '--input-type=module', '--eval', worker], timeoutMs: 45000 });
    const started = await supervisor.start({ task: input, profile, sandbox, parent: { agentId: 'windows-job-fixture' },
      onStdoutChunk: chunk => {
        stdout += chunk;
        const match = /^accepted ([1-9][0-9]*)\r?\n$/.exec(stdout);
        if (match) void writeFile(join(dir, 'omega-ready.tmp'), match[1], { flag: 'wx' })
          .then(() => rename(join(dir, 'omega-ready.tmp'), join(dir, 'omega-ready')))
          .catch(() => {});
      } });
    const terminal = await supervisor.wait(started.id);
    throw new Error(`Omega leaf exited before fencing assertion: ${JSON.stringify(terminal)}`);
  } finally {
    supervisor.dispose();
    await sandbox.dispose();
  }
}

try { await supervise(); }
catch (error) {
  await writeFile(join(dir, 'omega-failure'), String(error));
  process.exitCode = 1;
}
