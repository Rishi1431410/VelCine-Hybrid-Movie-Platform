#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.resolve(__dirname, '../apps/web/src');

const FORBIDDEN_PATTERNS = [
  {
    name: 'Fake Sarah / Alex Watch Party Member',
    regex: /\b(Sarah|Alex)\b/,
    fileFilter: (rel) => rel.includes('party'),
  },
  {
    name: 'Fake Wormhole Subtitle',
    regex: /wormhole.*doorway/i,
  },
  {
    name: 'Fake P2P Relay Telemetry',
    regex: /P2P Relay/i,
  },
  {
    name: 'Fake Bandwidth Saved MB',
    regex: /48\.2\s*MB/i,
  },
  {
    name: 'Simulated Voice Ducking Button',
    regex: /Test Voice Ducking/i,
  },
  {
    name: 'Fake NTP Drift Display',
    regex: /NTP Drift/i,
  },
  {
    name: 'Client-side crossOrigin Canvas Sampling',
    regex: /crossOrigin\s*=\s*['"]anonymous['"].*canvas|createCanvasContext/i,
  },
  {
    name: 'Client-side new Image() canvas dominant color extractor',
    regex: /new\s+Image\(\)[\s\S]*?crossOrigin\s*=\s*['"]anonymous['"]/,
  },
  {
    name: 'Unintended full-page reload on internal route',
    regex: /window\.location\.href\s*=\s*['"]\/(?!api\/|auth\/|admin\/export)[\w\/-]+['"]/,
  },
];

function scanDirectory(dir) {
  const violations = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist') {
        violations.push(...scanDirectory(fullPath));
      }
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const relPath = path.relative(SRC_DIR, fullPath).replace(/\\/g, '/');

      for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.fileFilter && !pattern.fileFilter(relPath)) {
          continue;
        }
        if (pattern.regex.test(content)) {
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            if (pattern.regex.test(lines[i])) {
              violations.push({
                file: relPath,
                line: i + 1,
                snippet: lines[i].trim().slice(0, 100),
                rule: pattern.name,
              });
            }
          }
        }
      }
    }
  }

  return violations;
}

console.log('🔍 Gate 1: Scanning apps/web/src for forbidden mocks & client canvas sampling...');
const violations = scanDirectory(SRC_DIR);

if (violations.length > 0) {
  console.error(`❌ Gate 1 FAILED: Found ${violations.length} forbidden mock pattern(s):`);
  for (const v of violations) {
    console.error(`  - ${v.file}:${v.line} [${v.rule}] -> "${v.snippet}"`);
  }
  process.exit(1);
} else {
  console.log('✅ Gate 1 PASS: Zero forbidden mock patterns or client canvas sampling found in apps/web/src.');
  process.exit(0);
}
