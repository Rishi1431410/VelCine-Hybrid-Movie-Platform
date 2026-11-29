#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Parse CLI flags: --version <ver> --channel <stable|beta> --notes <notes> --skip-build
const args = process.argv.slice(2);
function getArg(name, def = '') {
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && args[idx + 1]) {
    return args[idx + 1];
  }
  return def;
}

const isWindows = process.platform === 'win32';
const webPkgPath = path.resolve(rootDir, 'apps/web/package.json');
const webPkg = JSON.parse(fs.readFileSync(webPkgPath, 'utf8'));

const version = getArg('version', webPkg.version || '1.0.0');
const channel = (getArg('channel', 'stable') === 'beta' ? 'beta' : 'stable');
const notes = getArg('notes', `VelCine OTA Update ${version} (${channel} channel)`);
const skipBuild = args.includes('--skip-build');

console.log('\n===============================================================');
console.log(`     VELCINE SELF-HOSTED OTA RELEASE BUILDER (${channel.toUpperCase()})`);
console.log('===============================================================\n');

const distDir = path.resolve(rootDir, 'apps/web/dist');
const indexHtmlPath = path.resolve(distDir, 'index.html');

if (!skipBuild) {
  console.log('>>> Building web distribution (pnpm --filter @velcine/web build)...');
  execSync('pnpm --filter @velcine/web build', { cwd: rootDir, stdio: 'inherit' });
}

if (!fs.existsSync(indexHtmlPath)) {
  console.error(`ERROR: Web build missing index.html at ${indexHtmlPath}`);
  process.exit(1);
}

const otaDir = path.resolve(rootDir, 'dist-ota');
if (!fs.existsSync(otaDir)) {
  fs.mkdirSync(otaDir, { recursive: true });
}

const bundleFilename = `velcine-web-${version}.zip`;
const bundlePath = path.resolve(otaDir, bundleFilename);

console.log(`\n>>> Packaging flat zip archive (index.html at root) -> ${bundleFilename}...`);
if (fs.existsSync(bundlePath)) {
  fs.unlinkSync(bundlePath);
}

if (isWindows) {
  const psCmd = `Compress-Archive -Path '${distDir}/*' -DestinationPath '${bundlePath}' -Force`;
  execSync(`powershell -NoProfile -Command "${psCmd}"`, { stdio: 'inherit' });
} else {
  execSync(`cd "${distDir}" && zip -r -q "${bundlePath}" .`, { stdio: 'inherit' });
}

if (!fs.existsSync(bundlePath)) {
  console.error(`ERROR: Failed to create bundle at ${bundlePath}`);
  process.exit(1);
}

const bundleBuffer = fs.readFileSync(bundlePath);
const sha256 = crypto.createHash('sha256').update(bundleBuffer).digest('hex');
const sizeBytes = bundleBuffer.length;

console.log(`  Bundle Size: ${(sizeBytes / 1024 / 1024).toFixed(2)} MB (${sizeBytes} bytes)`);
console.log(`  SHA-256:     ${sha256}`);

// Persist into .cache/ota-releases.json
const cacheDir = path.resolve(rootDir, '.cache');
if (!fs.existsSync(cacheDir)) {
  fs.mkdirSync(cacheDir, { recursive: true });
}

const manifestPath = path.resolve(cacheDir, 'ota-releases.json');
let releases = { stable: [], beta: [] };

try {
  if (fs.existsSync(manifestPath)) {
    releases = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }
} catch {
  // Use blank fallback
}

const newRelease = {
  version,
  channel,
  bundleFilename,
  sha256,
  sizeBytes,
  releaseNotes: notes,
  mandatory: false,
  publishedAt: new Date().toISOString(),
};

releases[channel] = (releases[channel] || []).filter((r) => r.version !== version);
releases[channel].push(newRelease);

fs.writeFileSync(manifestPath, JSON.stringify(releases, null, 2), 'utf8');

console.log(`\n>>> Release registered successfully in local manifest (${manifestPath})`);
console.log(`  Version:   ${newRelease.version}`);
console.log(`  Channel:   ${newRelease.channel}`);
console.log(`  Filename:  ${newRelease.bundleFilename}`);
console.log(`  Published: ${newRelease.publishedAt}`);
console.log('\n===============================================================');
console.log('       OTA RELEASE PUBLISHED AND READY FOR SERVING');
console.log('===============================================================\n');
