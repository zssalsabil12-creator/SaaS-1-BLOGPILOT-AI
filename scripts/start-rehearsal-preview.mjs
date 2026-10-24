// Rehearsal preview starter: explicit env, detached spawn, pid file.
// Run: node scripts/start-rehearsal-preview.mjs
// NOTE: SSRF_ALLOWLIST is intentionally NOT set here (production-like deny
// stance). The launch rehearsal documents when loopback publishing is needed.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

process.env['CRON_SECRET'] = 'rehearsal-cron-secret-0123456789abcdef';
delete process.env['SSRF_ALLOWLIST'];

const child = spawn('node', ['.next/standalone/server.js'], {
  detached: true,
  stdio: ['ignore', 'ignore', 'ignore'],
  env: process.env,
  cwd: process.cwd(),
});
child.unref();
writeFileSync('preview-launch.pid', String(child.pid));
console.log(`preview started pid=${child.pid}`);
