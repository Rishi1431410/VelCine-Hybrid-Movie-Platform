import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_PETS_DIR = path.join(ROOT_DIR, 'apps', 'web', 'public', 'codex-pets');

function resolveCodexPetsSourceDir() {
  const codexHome = process.env.CODEX_HOME
    ? path.resolve(process.env.CODEX_HOME)
    : path.join(os.homedir(), '.codex');
  return path.join(codexHome, 'pets');
}

export function syncCodexPets() {
  fs.mkdirSync(PUBLIC_PETS_DIR, { recursive: true });
  const sourceDir = resolveCodexPetsSourceDir();
  const discovered = new Map();

  const scanDir = (baseDir, copyToPublic) => {
    if (!fs.existsSync(baseDir)) return;
    for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folderPath = path.join(baseDir, entry.name);
      const manifestPath = path.join(folderPath, 'pet.json');
      if (!fs.existsSync(manifestPath)) continue;

      let manifest;
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      } catch {
        continue;
      }

      const id = String(manifest.id || entry.name).trim();
      const spritesheetRel = String(manifest.spritesheetPath || 'spritesheet.webp').trim();
      const sheetSrc = path.join(folderPath, spritesheetRel);
      if (!id || !fs.existsSync(sheetSrc)) continue;

      if (copyToPublic) {
        const targetDir = path.join(PUBLIC_PETS_DIR, id);
        fs.mkdirSync(targetDir, { recursive: true });
        fs.copyFileSync(manifestPath, path.join(targetDir, 'pet.json'));
        fs.copyFileSync(sheetSrc, path.join(targetDir, path.basename(spritesheetRel)));
      }

      discovered.set(id, {
        id,
        displayName: String(manifest.displayName || id),
        description: String(manifest.description || ''),
        spritesheetPath: path.basename(spritesheetRel),
        spriteVersionNumber: Number(manifest.spriteVersionNumber || 2),
        kind: String(manifest.kind || 'creature'),
        baseUrl: `/codex-pets/${id}`,
      });
    }
  };

  // Scan already-bundled pets first, then override/add from ~/.codex/pets
  scanDir(PUBLIC_PETS_DIR, false);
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

  fs.writeFileSync(
    path.join(PUBLIC_PETS_DIR, 'registry.json'),
    `${JSON.stringify(registry, null, 2)}\n`,
    'utf8'
  );

  return registry;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  const result = syncCodexPets();
  console.log(
    `[pet:sync] Synced ${result.pets.length} Codex pet(s): ${result.pets.map((p) => p.id).join(', ')} -> apps/web/public/codex-pets/`
  );
}
