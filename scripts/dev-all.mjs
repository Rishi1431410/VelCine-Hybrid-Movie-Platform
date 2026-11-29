import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();
const processes = [];

function startProc(name, command, args, cwd = ROOT) {
  const proc = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  proc.on('exit', (code) => {
    console.log(`[VelCine dev:all] ${name} exited with code ${code}`);
  });
  processes.push(proc);
  return proc;
}

async function waitForUrl(url, label, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        console.log(`[VelCine dev:all] ${label} ready (${url})`);
        return true;
      }
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.warn(`[VelCine dev:all] ${label} timed out waiting on ${url}`);
  return false;
}

console.log('[VelCine dev:all] Booting Rust Media Engine (:8787) and Catalog Bridge (:8080)...');
startProc('media-engine', 'powershell', [
  '-ExecutionPolicy',
  'Bypass',
  '-File',
  path.join(ROOT, 'scripts', 'run_engine.ps1'),
]);
startProc('moviebox-bridge', 'npx', ['tsx', 'services/moviebox-bridge/src/server.ts']);

await Promise.all([
  waitForUrl('http://127.0.0.1:8787/health', 'Rust Media Engine (:8787)'),
  waitForUrl('http://127.0.0.1:8080/api/health', 'Catalog & Provider Bridge (:8080)'),
]);

console.log('[VelCine dev:all] Booting Web Frontend (:5173)...');
startProc('web', 'pnpm', ['--filter', '@velcine/web', 'dev', '--host']);

const shutdown = () => {
  for (const p of processes) {
    try {
      p.kill();
    } catch {
      // Ignore
    }
  }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
