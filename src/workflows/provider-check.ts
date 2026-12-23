import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';

// Trusted coordinator only. Do not populate process.env or forward provider response bodies.
export async function checkProvider(provider: string, file: URL, transport: typeof fetch) {
  if (provider !== 'nemotron') return 'Nemotron not selected';
  let key: string | undefined;
  try { key = parseEnv(await readFile(file, 'utf8')).NVIDIA_API_KEY; } catch { /* unavailable */ }
  if (!key || !/^[\x21-\x7e]+$/.test(key)) throw Error('NVIDIA_API_KEY is not configured');
  try {
    const response = await transport('https://integrate.api.nvidia.com/v1/models', {
      headers: {Authorization: `Bearer ${key}`}, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    await response.body?.cancel();
    if (response.ok) return 'NVIDIA model catalog reachable';
  } catch { /* never propagate transport diagnostics or headers */ }
  throw Error('NVIDIA provider check failed');
}

if (import.meta.main) {
  try { console.log(await checkProvider(process.argv[2] ?? '', new URL('../../.env.local', import.meta.url), fetch)); }
  catch (error) { console.error((error as Error).message); process.exitCode = 1; }
}
