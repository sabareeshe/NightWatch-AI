// Read-only preflight. Never serialize environment values or authentication output.
const packages = ['@future-agi/omega-core', '@future-agi/omega-sdk', '@future-agi/omega-memory'];
const checks = [];
for (const name of packages) {
  try {
    await import(name);
    checks.push({name, status: 'importable'});
  } catch (error) {
    checks.push({name, status: 'failed', errorType: error instanceof Error ? error.name : 'unknown'});
  }
}
const configuration = Object.fromEntries(['SONAR_TOKEN', 'SONAR_ORGANIZATION', 'SONAR_PROJECT_KEY', 'GITHUB_TOKEN'].map(name => [name, process.env[name] ? 'present (not authenticated)' : 'absent']));
console.log(JSON.stringify({platform: process.platform, node: process.version, packages: checks, configuration, liveReadiness: 'not established'}, null, 2));
if (checks.some(check => check.status === 'failed')) process.exitCode = 1;
export {};
