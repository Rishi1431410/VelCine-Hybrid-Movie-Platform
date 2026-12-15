import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PET_ID_REGEX = /^[a-z0-9][a-z0-9-]{0,63}$/i;

export type CodexPetParseResult =
  | { ok: true; petId: string }
  | { ok: false; error: string };

/**
 * Strictly parses either a full `npx codex-pets add <pet-name>` command
 * or a raw `<pet-name>`, rejecting any shell metacharacters, flags, or path traversal.
 */
export function parseCodexPetInstallInput(rawInput: unknown): CodexPetParseResult {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Pet command or ID must be a string.' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a pet name or `npx codex-pets add <name>` command.' };
  }
  if (/[;&|`$<>\\'"()\n\r\t]/.test(trimmed)) {
    return { ok: false, error: 'Invalid characters detected. Only letters, numbers, and hyphens are allowed.' };
  }

  const tokens = trimmed.split(/\s+/);
  let candidate = '';

  if (tokens.length === 1) {
    candidate = tokens[0];
  } else if (tokens[0] === 'codex-pets' && tokens[1] === 'add' && tokens.length === 3) {
    candidate = tokens[2];
  } else if (tokens[0] === 'npx') {
    let idx = 1;
    if (tokens[idx] === '-y' || tokens[idx] === '--yes') {
      idx += 1;
    }
    if (tokens[idx] === 'codex-pets' && tokens[idx + 1] === 'add' && tokens.length === idx + 3) {
      candidate = tokens[idx + 2];
    } else {
      return {
        ok: false,
        error: 'Command must match `npx codex-pets add <pet-name>` or a single `<pet-name>`.',
      };
    }
  } else {
    return {
      ok: false,
      error: 'Command must match `npx codex-pets add <pet-name>` or a single `<pet-name>`.',
    };
  }

  if (!PET_ID_REGEX.test(candidate)) {
    return {
      ok: false,
      error: 'Invalid pet ID. Must start with alphanumeric and contain only [a-z0-9-].',
    };
  }

  return { ok: true, petId: candidate.toLowerCase() };
}

export function resolveCodexPetsSourceDir(): string {
  const codexHome = process.env.CODEX_HOME
    ? path.resolve(process.env.CODEX_HOME)
    : path.join(os.homedir(), '.codex');
  return path.join(codexHome, 'pets');
}

export function resolvePublicCodexPetsDir(): string {
  const direct = path.resolve(process.cwd(), 'apps', 'web', 'public', 'codex-pets');
  if (fs.existsSync(path.dirname(direct))) return direct;
  const monorepoUp = path.resolve(process.cwd(), '..', '..', 'apps', 'web', 'public', 'codex-pets');
  return monorepoUp;
}

export interface SyncedPetSummary {
  id: string;
  displayName: string;
  description: string;
  spritesheetPath: string;
  spriteVersionNumber: number;
  kind: string;
  baseUrl: string;
}

export function syncCodexPetsToPublic(): { defaultPetId: string; pets: SyncedPetSummary[] } {
  const publicDir = resolvePublicCodexPetsDir();
  fs.mkdirSync(publicDir, { recursive: true });
  const sourceDir = resolveCodexPetsSourceDir();
  const discovered = new Map<string, SyncedPetSummary>();

  const scanDir = (baseDir: string, copyToPublic: boolean) => {
    if (!fs.existsSync(baseDir)) return;
    for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folderPath = path.join(baseDir, entry.name);
      const manifestPath = path.join(folderPath, 'pet.json');
      if (!fs.existsSync(manifestPath)) continue;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const id = String(manifest.id || entry.name).trim();
        const sheetName = path.basename(String(manifest.spritesheetPath || 'spritesheet.webp'));
        const sheetSrc = path.join(folderPath, sheetName);
        if (!id || !fs.existsSync(sheetSrc)) continue;

        if (copyToPublic) {
          const targetDir = path.join(publicDir, id);
          fs.mkdirSync(targetDir, { recursive: true });
          fs.copyFileSync(manifestPath, path.join(targetDir, 'pet.json'));
          fs.copyFileSync(sheetSrc, path.join(targetDir, sheetName));
        }

        discovered.set(id, {
          id,
          displayName: String(manifest.displayName || id),
          description: String(manifest.description || ''),
          spritesheetPath: sheetName,
          spriteVersionNumber: Number(manifest.spriteVersionNumber || 2),
          kind: String(manifest.kind || 'creature'),
          baseUrl: `/codex-pets/${id}`,
        });
      } catch {
        // Ignore malformed manifest
      }
    }
  };

  scanDir(publicDir, false);
  scanDir(sourceDir, true);

  const pets = Array.from(discovered.values()).sort((a, b) => {
    if (a.id === 'eva-coder') return -1;
    if (b.id === 'eva-coder') return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  const registry = {
    defaultPetId: pets.some((p) => p.id === 'eva-coder') ? 'eva-coder' : pets[0]?.id || 'eva-coder',
    updatedAt: new Date().toISOString(),
    pets,
  };

  fs.writeFileSync(path.join(publicDir, 'registry.json'), `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  return { defaultPetId: registry.defaultPetId, pets };
}

export async function installCodexPetCli(rawInput: unknown): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  pet?: SyncedPetSummary;
  pets?: SyncedPetSummary[];
}> {
  const parsed = parseCodexPetInstallInput(rawInput);
  if (!parsed.ok) {
    return { ok: false, status: 400, error: parsed.error };
  }
  const petId = parsed.petId;

  const npxCliJs = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');
  try {
    if (fs.existsSync(npxCliJs)) {
      await execFileAsync(process.execPath, [npxCliJs, '--yes', 'codex-pets', 'add', petId], {
        shell: false,
        timeout: 45000,
      });
    } else {
      await execFileAsync('npx', ['--yes', 'codex-pets', 'add', petId], {
        shell: false,
        timeout: 45000,
      });
    }
  } catch (err: any) {
    const msg = String(err?.stderr || err?.message || 'Failed to install pet via codex-pets CLI');
    return { ok: false, status: 422, error: msg.split(/\r?\n/)[0] || 'Pet install failed' };
  }

  const synced = syncCodexPetsToPublic();
  const pet = synced.pets.find((p) => p.id.toLowerCase() === petId);
  if (!pet) {
    return {
      ok: false,
      status: 404,
      error: `Pet "${petId}" was not found after running codex-pets.`,
    };
  }

  return { ok: true, status: 200, pet, pets: synced.pets };
}
