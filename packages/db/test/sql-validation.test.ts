import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('SQL Migrations & Schema Validation Suite', () => {
  const rootDir = path.resolve(__dirname, '../../..');
  const migration0Path = path.join(rootDir, 'supabase/migrations/20261124000000_init_hybrid_schema.sql');
  const migration1Path = path.join(rootDir, 'supabase/migrations/20261124000001_rls_and_rpc.sql');
  const seedPath = path.join(rootDir, 'supabase/seed.sql');

  const migration0 = fs.readFileSync(migration0Path, 'utf-8');
  const migration1 = fs.readFileSync(migration1Path, 'utf-8');
  const migration2Path = path.join(rootDir, 'supabase/migrations/20261124000002_auth_and_integrity.sql');
  const migration2 = fs.readFileSync(migration2Path, 'utf-8');
  const seedSql = fs.readFileSync(seedPath, 'utf-8');

  it('validates all required PostgreSQL extensions are enabled', () => {
    expect(migration0).toMatch(/CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+"?uuid-ossp"?/i);
    expect(migration0).toMatch(/CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+"?pgcrypto"?/i);
    expect(migration0).toMatch(/CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+"?vector"?/i);
  });

  it('validates all 10 core tables are defined with required columns & constraints', () => {
    const requiredTables = [
      'public.profiles',
      'public.catalog_items',
      'public.user_interactions',
      'public.watch_progress',
      'public.watch_parties',
      'public.watch_party_members',
      'public.watch_party_messages',
      'public.sync_ai_sessions',
      'public.sync_ai_messages',
      'public.offline_downloads_meta'
    ];

    for (const tbl of requiredTables) {
      const regex = new RegExp(`CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+${tbl.replace('.', '\\.')}`, 'i');
      expect(migration0).toMatch(regex);
    }

    // Embedding column & HNSW index
    expect(migration0).toMatch(/embedding\s+vector\(384\)/i);
    expect(migration0).toMatch(/USING\s+hnsw\s+\(embedding\s+vector_cosine_ops\)/i);

    // Updated_at trigger verification
    expect(migration0).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+set_updated_at/i);
    expect(migration0).toMatch(/trg_catalog_items_updated_at/i);
    expect(migration0).toMatch(/trg_watch_progress_updated_at/i);
  });

  it('validates Row Level Security (RLS) is activated on every table', () => {
    const rlsTables = [
      'public.profiles',
      'public.catalog_items',
      'public.user_interactions',
      'public.watch_progress',
      'public.watch_parties',
      'public.watch_party_members',
      'public.watch_party_messages',
      'public.sync_ai_sessions',
      'public.sync_ai_messages',
      'public.offline_downloads_meta'
    ];

    for (const tbl of rlsTables) {
      const regex = new RegExp(`ALTER\\s+TABLE\\s+${tbl.replace('.', '\\.')}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i');
      expect(migration1).toMatch(regex);
    }
  });

  it('validates RPC function signatures for pgvector search and delta pull', () => {
    // match_movies_by_embedding
    expect(migration1).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.match_movies_by_embedding/i);
    expect(migration1).toMatch(/query_embedding\s+vector\(384\)/i);
    expect(migration1).toMatch(/RETURNS\s+TABLE/i);
    expect(migration1).toMatch(/c\.embedding\s+<=>\s+query_embedding/i);

    // pull_changes_since
    expect(migration1).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.pull_changes_since/i);
    expect(migration1).toMatch(/last_pulled_at\s+timestamptz/i);
    expect(migration1).toMatch(/RETURNS\s+jsonb/i);
    expect(migration1).toMatch(/SECURITY\s+DEFINER/i);
  });

  it('validates seed.sql contains 20 realistic records with 384-dimensional embeddings', () => {
    const insertMatches = seedSql.match(/INSERT\s+INTO\s+public\.catalog_items/gi);
    expect(insertMatches?.length).toBe(20);

    // Check titles of iconic test films
    expect(seedSql).toContain('Inception');
    expect(seedSql).toContain('Interstellar');
    expect(seedSql).toContain('The Dark Knight');
    expect(seedSql).toContain('Dune');
    expect(seedSql).toContain('Severance');
    expect(seedSql).toContain('Arcane');

    // Extract an embedding vector string and verify 384 dimensions
    const vectorMatch = seedSql.match(/'\[([\d.,\s-]+)\]'/);
    expect(vectorMatch).not.toBeNull();
    const floatElements = vectorMatch![1].split(',');
    expect(floatElements.length).toBe(384);

    // Verify L2 normalization: sum of squares ≈ 1.0
    const normSq = floatElements.map(x => parseFloat(x)).reduce((sum, val) => sum + val * val, 0);
    expect(Math.abs(normSq - 1.0)).toBeLessThan(0.01);
  });

  it('validates auth trigger and guest data linking RPC in migration 2', () => {
    expect(migration2).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.handle_new_user/i);
    expect(migration2).toMatch(/CREATE\s+TRIGGER\s+on_auth_user_created/i);
    expect(migration2).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.link_guest_data/i);
    expect(migration2).toMatch(/guest_user_id\s+uuid,\s+target_user_id\s+uuid/i);
    expect(migration2).toMatch(/ALTER\s+TABLE\s+public\.offline_downloads_meta\s+ADD\s+COLUMN\s+sha256_hash/i);
  });
});
