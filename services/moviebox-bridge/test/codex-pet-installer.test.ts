import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { parseCodexPetInstallInput } from '../src/pets/codex-pet-installer';
import { createMovieBoxBridgeApp } from '../src/server';
import { ProviderRegistry } from '../src/providers/registry';
import { StreamRelayProxy } from '../src/proxy/stream-relay';
import { TheIntroDBService } from '../src/introdb/theintrodb';

describe('Codex Pet CLI Parser & Strict Injection Guard', () => {
  it('parses valid npx codex-pets add commands and raw pet IDs', () => {
    expect(parseCodexPetInstallInput('npx codex-pets add pixel-cat')).toEqual({
      ok: true,
      petId: 'pixel-cat',
    });
    expect(parseCodexPetInstallInput('npx -y codex-pets add eva-coder')).toEqual({
      ok: true,
      petId: 'eva-coder',
    });
    expect(parseCodexPetInstallInput('codex-pets add boba')).toEqual({
      ok: true,
      petId: 'boba',
    });
    expect(parseCodexPetInstallInput('astro-fox')).toEqual({
      ok: true,
      petId: 'astro-fox',
    });
  });

  it('strictly rejects shell injection, extra tokens, and path traversal', () => {
    const badInputs = [
      'npx codex-pets add foo; rm -rf /',
      'npx codex-pets add foo && whoami',
      'npx codex-pets add foo | cat /etc/passwd',
      'npx codex-pets add $(id)',
      'npx codex-pets add `id`',
      'npx codex-pets add ../../etc/passwd',
      'npx codex-pets remove eva-coder',
      'rm -rf /',
      '',
    ];

    for (const raw of badInputs) {
      const res = parseCodexPetInstallInput(raw);
      expect(res.ok, `Expected rejection for: ${raw}`).toBe(false);
    }
  });

  it('rejects injection attempts at POST /api/pets/install with HTTP 400', async () => {
    const app = createMovieBoxBridgeApp(
      new ProviderRegistry(),
      new StreamRelayProxy(),
      new TheIntroDBService()
    );
    const resp = await request(app)
      .post('/api/pets/install')
      .send({ commandOrId: 'npx codex-pets add foo; rm -rf /' });

    expect(resp.status).toBe(400);
    expect(resp.body.ok).toBe(false);
    expect(String(resp.body.error || '')).toMatch(/invalid|characters/i);
  });
});
