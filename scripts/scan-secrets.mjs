#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const DIRS_TO_SCAN = ['apps/web/src', 'packages/db/src', 'packages/providers/src'];
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];

const SUSPICIOUS_PATTERNS = [
  { name: 'Private Key', regex: /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'AWS Access Key', regex: /\b(AKIA|ABIA|ACCA)[0-9A-Z]{16}\b/ },
  { name: 'Raw TMDB API Key assignment', regex: /(?:tmdbKey|TMDB_API_KEY)\s*[:=]\s*['"][a-f0-9]{32}['"]/i },
  { name: 'Hardcoded JWT Secret', regex: /(?:jwtSecret|JWT_SECRET)\s*[:=]\s*['"][a-zA-Z0-9_\-]{16,}['"]/i },
];

function scanDir(dir, findings) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist' && entry.name !== '.cache') {
        scanDir(fullPath, findings);
      }
    } else if (EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const pattern of SUSPICIOUS_PATTERNS) {
        if (pattern.regex.test(content)) {
          findings.push({ file: fullPath, pattern: pattern.name });
        }
      }
    }
  }
}

const findings = [];
for (const dir of DIRS_TO_SCAN) {
  scanDir(dir, findings);
}

if (findings.length > 0) {
  console.error('\x1b[31m[VelCine Secret Scanner] Potential hardcoded secrets found:\x1b[0m');
  for (const f of findings) {
    console.error(`  - ${f.file}: ${f.pattern}`);
  }
  process.exit(1);
} else {
  console.log('\x1b[32m[VelCine Secret Scanner] PASS: 0 hardcoded secrets detected in client packages.\x1b[0m');
  process.exit(0);
}
