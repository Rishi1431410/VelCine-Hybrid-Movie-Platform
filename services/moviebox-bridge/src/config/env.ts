import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';

dns.setDefaultResultOrder('ipv4first');

let envLoaded = false;

function parseEnvContent(raw: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    pairs.push([key, value]);
  }

  return pairs;
}

function findWorkspaceRoot(startDir: string): string | null {
  let curr = path.resolve(startDir);
  for (let i = 0; i < 6; i++) {
    if (
      fs.existsSync(path.join(curr, 'pnpm-workspace.yaml')) ||
      fs.existsSync(path.join(curr, '.env'))
    ) {
      return curr;
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  return null;
}

/**
 * Explicitly loads the monorepo workspace root `.env` (and `.env.local`) without
 * overwriting existing shell env variables, and logs safe key presence at boot.
 */
export function loadWorkspaceEnv(force = false): void {
  if (envLoaded && !force) return;
  envLoaded = true;

  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return;
  }

  const rootFromCwd = findWorkspaceRoot(process.cwd());
  const rootFromFile = findWorkspaceRoot(__dirname);
  const candidateDirs = Array.from(
    new Set(
      [
        rootFromFile,
        rootFromCwd,
        path.resolve(__dirname, '../../../..'),
        process.cwd(),
      ].filter((d): d is string => Boolean(d))
    )
  );

  const seenFiles = new Set<string>();
  const envFiles = ['.env', '.env.local'];

  for (const dir of candidateDirs) {
    for (const fileName of envFiles) {
      const fullPath = path.join(dir, fileName);
      if (seenFiles.has(fullPath)) continue;
      seenFiles.add(fullPath);

      try {
        if (!fs.existsSync(fullPath)) continue;
        const content = fs.readFileSync(fullPath, 'utf8');
        for (const [key, value] of parseEnvContent(content)) {
          if (force || process.env[key] === undefined || process.env[key] === '') {
            process.env[key] = value;
          }
        }
      } catch {
        // Ignore unreadable optional env files
      }
    }
  }

  const auth = getTmdbAuthConfig();
  if (auth) {
    console.log(`[VelCine Env] TMDB_API_KEY: loaded (${auth.mode}, length ${auth.token.length})`);
  } else {
    console.warn('[VelCine Env] TMDB_API_KEY: not set (fallback mode active)');
  }
}

export function getTmdbAuthConfig(): { mode: 'bearer' | 'api_key'; token: string } | null {
  const raw =
    process.env.TMDB_API_KEY?.trim() ||
    process.env.TMDB_READ_TOKEN?.trim() ||
    process.env.TMDB_ACCESS_TOKEN?.trim() ||
    '';

  if (!raw) return null;

  if (raw.startsWith('eyJ') || raw.length > 48) {
    return { mode: 'bearer', token: raw };
  }

  return { mode: 'api_key', token: raw };
}

export function hasTmdbConfigured(): boolean {
  return getTmdbAuthConfig() !== null;
}
