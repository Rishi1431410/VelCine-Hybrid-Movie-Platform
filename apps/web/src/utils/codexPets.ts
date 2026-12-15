export const DEFAULT_CODEX_PET_ID = 'eva-coder';
export const ACTIVE_PET_STORAGE_KEY = 'velcine_active_codex_pet_v1';
export const ACTIVE_PET_EVENT = 'velcine:active-pet-changed';
export const SYNC_PET_SIZE_STORAGE_KEY = 'velcine_sync_pet_size_v1';
export const SYNC_PET_SIZE_EVENT = 'velcine:pet-size-changed';
export const DEFAULT_CODEX_PET_SIZE = 96;
export const MIN_CODEX_PET_SIZE = 48;
export const MAX_CODEX_PET_SIZE = 200;

export function clampCodexPetSize(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_CODEX_PET_SIZE;
  return Math.max(MIN_CODEX_PET_SIZE, Math.min(MAX_CODEX_PET_SIZE, Math.round(raw / 4) * 4));
}

export function loadCodexPetSize(): number {
  if (typeof window === 'undefined') return DEFAULT_CODEX_PET_SIZE;
  try {
    const raw = localStorage.getItem(SYNC_PET_SIZE_STORAGE_KEY);
    if (!raw) return DEFAULT_CODEX_PET_SIZE;
    return clampCodexPetSize(Number(raw));
  } catch {
    return DEFAULT_CODEX_PET_SIZE;
  }
}

export function saveCodexPetSize(sizePx: number): number {
  const clamped = clampCodexPetSize(sizePx);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SYNC_PET_SIZE_STORAGE_KEY, String(clamped));
      window.dispatchEvent(new CustomEvent(SYNC_PET_SIZE_EVENT, { detail: clamped }));
    } catch {
      // Non-fatal
    }
  }
  return clamped;
}

export async function installCodexPetFromCli(commandOrId: string): Promise<{
  ok: boolean;
  pet?: CodexPetManifest;
  pets?: CodexPetManifest[];
  error?: string;
}> {
  try {
    const resp = await fetch('/api/pets/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commandOrId }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `Install failed (HTTP ${resp.status}). Make sure the local VelCine Bridge is running.`,
      };
    }
    return { ok: true, pet: data.pet, pets: data.pets };
  } catch {
    return {
      ok: false,
      error: 'Local VelCine Bridge unreachable (Standalone Mode cannot run CLI installs).',
    };
  }
}

export interface CodexPetManifest {
  id: string;
  displayName: string;
  description: string;
  spritesheetPath: string;
  spriteVersionNumber?: number;
  kind?: string;
  baseUrl: string;
}

export const FALLBACK_CODEX_PETS: CodexPetManifest[] = [
  {
    id: 'eva-coder',
    displayName: 'EVA Coder',
    description: 'A glossy white EVA-inspired software developer pet with blue coding accents.',
    spritesheetPath: 'spritesheet.webp',
    spriteVersionNumber: 2,
    kind: 'creature',
    baseUrl: '/codex-pets/eva-coder',
  },
  {
    id: 'boba',
    displayName: 'Boba',
    description: 'A tiny otter sipping bubble tea while keeping you company.',
    spritesheetPath: 'spritesheet.webp',
    spriteVersionNumber: 2,
    kind: 'creature',
    baseUrl: '/codex-pets/boba',
  },
];

export function loadActiveCodexPetId(): string {
  if (typeof window === 'undefined') return DEFAULT_CODEX_PET_ID;
  try {
    return localStorage.getItem(ACTIVE_PET_STORAGE_KEY) || DEFAULT_CODEX_PET_ID;
  } catch {
    return DEFAULT_CODEX_PET_ID;
  }
}

export function saveActiveCodexPetId(petId: string): void {
  if (typeof window === 'undefined') return;
  const clean = petId.trim() || DEFAULT_CODEX_PET_ID;
  try {
    localStorage.setItem(ACTIVE_PET_STORAGE_KEY, clean);
    window.dispatchEvent(new CustomEvent(ACTIVE_PET_EVENT, { detail: clean }));
  } catch {
    // Non-fatal
  }
}

export async function fetchCodexPetsRegistry(): Promise<CodexPetManifest[]> {
  try {
    const resp = await fetch('/api/pets', { signal: AbortSignal.timeout(2500) });
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.pets) && data.pets.length > 0) {
        return data.pets;
      }
    }
  } catch {
    // Fallback to static bundled registry below
  }

  try {
    const regResp = await fetch('/codex-pets/registry.json', { signal: AbortSignal.timeout(2500) });
    if (regResp.ok) {
      const reg = await regResp.json();
      if (Array.isArray(reg?.pets) && reg.pets.length > 0) {
        return reg.pets;
      }
    }
  } catch {
    // Fallback to built-in list below
  }

  return FALLBACK_CODEX_PETS;
}
