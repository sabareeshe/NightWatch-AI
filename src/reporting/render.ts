import { morningReport } from './morning.ts';

export function renderMorning(...inputs: Parameters<typeof morningReport>) {
  const r = morningReport(...inputs);
  const lines = [
    `Elapsed: ${r.elapsedMs} ms`,
    `Discovery samples: ${r.scans} (${r.idleSamples} idle)`,
    `Attempts: ${r.attempts.blocked} blocked, ${r.attempts.rejected} rejected, ${r.attempts.observed} observed but unverified`,
    `Measured requests: ${r.measuredRequests ?? 'not measured'} (${r.unmeasuredAttempts} attempts without measurement)`,
    `Verified repairs: ${r.verifiedRepairs}`,
    'Promotion disabled.',
  ];
  // Render only controlled labels and validated numeric aggregates, not raw evidence text.
  return {
    json: JSON.stringify(r, null, 2) + '\n',
    markdown: '# NightWatch morning report\n\n' + lines.map(line => '- ' + line).join('\n') + '\n',
    html: '<!doctype html><html lang="en"><meta charset="utf-8"><title>NightWatch morning report</title><h1>NightWatch morning report</h1><ul>' + lines.map(line => `<li>${line}</li>`).join('') + '</ul></html>\n',
  };
}
