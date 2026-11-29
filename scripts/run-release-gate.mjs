#!/usr/bin/env node
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const isWindows = process.platform === 'win32';
const pnpmCmd = isWindows ? 'pnpm.cmd' : 'pnpm';
const pythonCmd = isWindows ? 'python' : 'python3';
const cargoCmd = 'cargo';

const venvPytest = isWindows
  ? path.resolve(rootDir, 'services/ml-api/.venv/Scripts/pytest.exe')
  : path.resolve(rootDir, 'services/ml-api/.venv/bin/pytest');
import fs from 'fs';
const pytestCmd = fs.existsSync(venvPytest) ? venvPytest : 'pytest';

const gates = [
  {
    name: 'Gate 1: Service & API Connectivity Pre-Flight',
    cmd: 'node',
    args: ['scripts/check-connections.mjs'],
    cwd: rootDir,
  },
  {
    name: 'Gate 2: Static Analysis (Typecheck + Zero-Mock Scan + Secret Leak Scan)',
    cmd: pnpmCmd,
    args: ['test:static'],
    cwd: rootDir,
  },
  {
    name: 'Gate 3: Supertest API Security & RBAC Contract',
    cmd: pnpmCmd,
    args: ['test:api'],
    cwd: rootDir,
  },
  {
    name: 'Gate 4: Monorepo Vitest Unit & Integration Suites',
    cmd: pnpmCmd,
    args: ['test'],
    cwd: rootDir,
  },
  {
    name: 'Gate 5: Python ML API Unit Tests',
    cmd: pytestCmd,
    args: ['-v'],
    cwd: path.resolve(rootDir, 'services/ml-api'),
  },
  {
    name: 'Gate 6: Rust Media Engine Cargo Tests',
    cmd: cargoCmd,
    args: ['test'],
    cwd: path.resolve(rootDir, 'services/media-engine'),
  },
  {
    name: 'Gate 7: Performance & Concurrency Load Benchmark',
    cmd: 'node',
    args: ['scripts/run-perf-load.mjs'],
    cwd: rootDir,
  },
  {
    name: 'Gate 8: Playwright WCAG 2.1 AA Accessibility Audit',
    cmd: pnpmCmd,
    args: ['test:a11y'],
    cwd: rootDir,
  },
  {
    name: 'Gate 9: Playwright Zero-Tolerance Bug-Hunter Audit',
    cmd: pnpmCmd,
    args: ['test:hunter'],
    cwd: rootDir,
  },
  {
    name: 'Gate 10: Playwright Complete Site Crawl (Desktop & Mobile 24+ Routes)',
    cmd: pnpmCmd,
    args: ['--filter', '@velcine/web', 'exec', 'playwright', 'test', 'e2e/complete-site-crawl.spec.ts', '--reporter=list'],
    cwd: rootDir,
  },
];

console.log('\n===============================================================');
console.log('       VELCINE PRE-PART-7 COMPREHENSIVE RELEASE GATE');
console.log('===============================================================\n');

const startTime = Date.now();
const results = [];

for (let i = 0; i < gates.length; i++) {
  const gate = gates[i];
  console.log(`\n---------------------------------------------------------------`);
  console.log(`[${i + 1}/${gates.length}] RUNNING: ${gate.name}`);
  console.log(`Command: ${gate.cmd} ${gate.args.join(' ')}`);
  console.log(`---------------------------------------------------------------\n`);

  const gateStart = Date.now();
  const res = spawnSync(gate.cmd, gate.args, {
    cwd: gate.cwd,
    stdio: 'inherit',
    env: { ...process.env, CI: '1' },
    shell: isWindows,
  });

  const durationSec = ((Date.now() - gateStart) / 1000).toFixed(1);

  if (res.status === 0) {
    console.log(`\n-> [PASS] ${gate.name} (${durationSec}s)\n`);
    results.push({ name: gate.name, status: 'PASS', duration: `${durationSec}s` });
  } else {
    console.error(`\n-> [FAIL] ${gate.name} failed with exit code ${res.status} (${durationSec}s)\n`);
    results.push({ name: gate.name, status: 'FAIL', duration: `${durationSec}s`, code: res.status });
    console.error(`\n===============================================================`);
    console.error(`RELEASE GATE HALTED AT ${gate.name}`);
    console.error(`===============================================================\n`);
    process.exit(res.status || 1);
  }
}

const totalDurationSec = ((Date.now() - startTime) / 1000).toFixed(1);

console.log('\n===============================================================');
console.log('              ALL 10 RELEASE GATES PASSED 100%');
console.log('===============================================================');
results.forEach((r, idx) => {
  console.log(`  [OK] Gate ${idx + 1}: ${r.name} (${r.duration})`);
});
console.log(`\nTotal Duration: ${totalDurationSec}s`);
console.log('STATUS: VERIFIED GO FOR PART 7 (ANDROID)\n');
process.exit(0);
