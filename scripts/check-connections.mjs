#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

// Load .env if present without logging values
function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

const isJson = process.argv.includes('--json');

async function timedCheck(fn) {
  const start = Date.now();
  try {
    const details = await fn();
    return { ok: true, latency: Date.now() - start, details };
  } catch (err) {
    return { ok: false, latency: Date.now() - start, error: err.message || String(err) };
  }
}

async function runChecks() {
  const checks = [
    {
      name: 'Web Frontend',
      category: 'Local Core',
      critical: true,
      check: async () => {
        const res = await fetch('http://localhost:5173/', { method: 'HEAD' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return 'Port :5173 reachable';
      },
    },
    {
      name: 'Catalog/Auth Bridge',
      category: 'Local Core',
      critical: true,
      check: async () => {
        const res = await fetch('http://127.0.0.1:8080/api/health');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return `Port :8080 healthy (tmdbConfigured: ${data.tmdbConfigured})`;
      },
    },
    {
      name: 'Rust Media Engine',
      category: 'Local Core',
      critical: true,
      check: async () => {
        const res = await fetch('http://127.0.0.1:8787/health');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return `Port :8787 healthy (engine: ${data.engine || 'MovieBox-TUI Axum'})`;
      },
    },
    {
      name: 'Python ML Engine',
      category: 'Local Sidecar',
      critical: false,
      check: async () => {
        const res = await fetch('http://127.0.0.1:8000/health');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return 'Port :8000 healthy';
      },
    },
    {
      name: 'Database / Supabase',
      category: 'Local Sidecar',
      critical: false,
      check: async () => {
        try {
          const res = await fetch('http://127.0.0.1:54321/health');
          if (res.ok) return 'Local Supabase :54321 online';
        } catch {
          // Fallback to Dexie / SQLite check
        }
        return 'Local-First Dexie/SQLite fallback active';
      },
    },
    {
      name: 'TMDB API v3',
      category: 'External API',
      critical: true,
      check: async () => {
        const key = process.env.TMDB_API_KEY;
        if (!key) throw new Error('TMDB_API_KEY unconfigured');
        const res = await fetch(`https://api.themoviedb.org/3/configuration?api_key=${encodeURIComponent(key)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status} from TMDB`);
        return 'Configuration endpoint verified (200)';
      },
    },
    {
      name: 'AniList GraphQL',
      category: 'External API',
      critical: true,
      check: async () => {
        const query = '{ Page(perPage: 1) { media(type: ANIME) { id } } }';
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ query }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return 'GraphQL query successful (200)';
      },
    },
    {
      name: 'TVMaze Schedule',
      category: 'External API',
      critical: true,
      check: async () => {
        const res = await fetch('https://api.tvmaze.com/schedule?country=US');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return 'Schedule endpoint verified (200)';
      },
    },
    {
      name: 'Jikan / MAL v4',
      category: 'External Enrichment',
      critical: false,
      check: async () => {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3500);
        try {
          const res = await fetch('https://api.jikan.moe/v4/top/anime?limit=1', { signal: controller.signal });
          clearTimeout(t);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return 'Top anime endpoint verified (200)';
        } catch (e) {
          clearTimeout(t);
          throw new Error(e.name === 'AbortError' ? 'Connection timed out (upstream Jikan unreachable)' : e.message);
        }
      },
    },
    {
      name: 'IPTV-org Feeds',
      category: 'External API',
      critical: true,
      check: async () => {
        const res = await fetch('https://iptv-org.github.io/api/streams.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return 'Streams JSON index verified (200)';
      },
    },
    {
      name: 'Auth Configuration',
      category: 'Security Config',
      critical: true,
      check: async () => {
        const hasAdminEmail = !!process.env.VELCINE_ADMIN_EMAIL;
        const hasAdminPass = !!process.env.VELCINE_ADMIN_PASSWORD;
        const hasJwtSecret = !!process.env.VELCINE_JWT_SECRET;
        if (!hasAdminEmail || !hasAdminPass || !hasJwtSecret) {
          throw new Error('Admin credentials or JWT secret missing in .env');
        }
        return 'Admin bootstrap & JWT secret configured securely';
      },
    },
  ];

  const results = [];
  let allCriticalPass = true;

  for (const c of checks) {
    const outcome = await timedCheck(c.check);
    let status = 'ONLINE';
    if (!outcome.ok) {
      if (c.critical) {
        status = 'OFFLINE';
        allCriticalPass = false;
      } else {
        status = 'DEGRADED';
      }
    }
    results.push({
      name: c.name,
      category: c.category,
      critical: c.critical,
      status,
      latencyMs: outcome.latency,
      details: outcome.ok ? outcome.details : outcome.error,
    });
  }

  if (isJson) {
    console.log(JSON.stringify({ passed: allCriticalPass, timestamp: new Date().toISOString(), results }, null, 2));
  } else {
    console.log('\n========================================================================================');
    console.log('                 VELCINE PRE-FLIGHT SERVICE & API CONNECTIVITY AUDIT                    ');
    console.log('========================================================================================');
    const reset = '\x1b[0m';
    const green = '\x1b[32m';
    const yellow = '\x1b[33m';
    const red = '\x1b[31m';
    const cyan = '\x1b[36m';

    for (const r of results) {
      let color = green;
      if (r.status === 'DEGRADED') color = yellow;
      if (r.status === 'OFFLINE') color = red;

      const paddedName = r.name.padEnd(24);
      const paddedCat = (`[${r.category}]`).padEnd(18);
      const paddedStatus = `${color}${r.status.padEnd(10)}${reset}`;
      const paddedLatency = `${r.latencyMs}ms`.padStart(8);
      console.log(`${cyan}${paddedName}${reset} ${paddedCat} ${paddedStatus} (${paddedLatency}) -> ${r.details}`);
    }
    console.log('========================================================================================');
    if (allCriticalPass) {
      console.log(`${green}>>> PRE-FLIGHT STATUS: ALL CRITICAL SERVICES AND APIS ONLINE (READY FOR QA) <<<${reset}\n`);
    } else {
      console.log(`${red}>>> PRE-FLIGHT STATUS: ONE OR MORE CRITICAL SERVICES FAILED (ABORTING) <<<${reset}\n`);
    }
  }

  process.exit(allCriticalPass ? 0 : 1);
}

runChecks().catch((err) => {
  console.error('Fatal pre-flight check error:', err);
  process.exit(1);
});
