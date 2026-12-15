import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const ROOT = process.cwd();
const processes = [];

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, '127.0.0.1');
  });
}

async function pickFreeBridgePort() {
  const candidates = [8080, 8081, 8082, 8083, 8088, 18080];
  for (const p of candidates) {
    if (await isPortFree(p)) return p;
  }
  return 8081;
}

function startProc(name, command, args, cwd = ROOT, extraEnv = {}) {
  const proc = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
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

const bridgePort = await pickFreeBridgePort();
fs.mkdirSync(path.join(ROOT, '.cache'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.cache', 'bridge-port'), String(bridgePort), 'utf8');
if (bridgePort !== 8080) {
  console.log(`[VelCine dev:all] Port 8080 is in use by another app; auto-routing Bridge to :${bridgePort}`);
}

console.log(`[VelCine dev:all] Booting Rust Media Engine (:8787) and Catalog Bridge (:${bridgePort})...`);
startProc('media-engine', 'powershell', [
  '-ExecutionPolicy',
  'Bypass',
  '-File',
  path.join(ROOT, 'scripts', 'run_engine.ps1'),
]);
startProc('moviebox-bridge', 'npx', ['--yes', 'tsx', 'services/moviebox-bridge/src/server.ts'], ROOT, {
  PORT: String(bridgePort),
});

await Promise.all([
  waitForUrl('http://127.0.0.1:8787/health', 'Rust Media Engine (:8787)'),
  waitForUrl(`http://127.0.0.1:${bridgePort}/api/health`, `Catalog & Provider Bridge (:${bridgePort})`),
]);

console.log('[VelCine dev:all] Booting Web Frontend (:5173)...');
startProc('web', 'pnpm', ['--filter', '@velcine/web', 'dev', '--host'], ROOT, {
  BRIDGE_PORT: String(bridgePort),
});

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
