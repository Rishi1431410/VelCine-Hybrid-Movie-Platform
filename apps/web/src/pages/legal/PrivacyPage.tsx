export function PrivacyPage() {
  return (
    <div data-testid="page-privacy" className="max-w-3xl mx-auto px-6 sm:px-10 py-10 space-y-6 text-[var(--text-primary)]">
      <div className="space-y-2">
        <span className="text-xs font-mono uppercase tracking-widest text-[var(--accent-velvet)]">Privacy Policy</span>
        <h1 className="font-editorial text-3xl font-bold">How VelCine Handles Your Data</h1>
      </div>

      {[
        {
          title: '1. Account & Preference Information',
          body: 'When you register a VelCine account, we store your email, username, hashed password (salted scrypt), watchlist bookmarks, and playback progress so you can resume across devices. Guest Mode stores watch progress and bookmarks locally in IndexedDB/SQLite without requiring an email.',
        },
        {
          title: '2. Local-First Storage (Dexie / SQLite)',
          body: 'Playback timestamps, audio language defaults, and offline download integrity checksums live locally in browser IndexedDB or Android SQLite for instant startup and offline continuity.',
        },
        {
          title: '3. Device-Local BYOK AI Encryption',
          body: 'Your Sync AI API keys (Gemini, Groq, OpenAI, OpenRouter) are encrypted on-device with AES-256-GCM inside your local Client Key Vault. We never upload or store user LLM API keys inside cloud databases.',
        },
        {
          title: '4. First-Party Telemetry',
          body: 'VelCine records anonymized aggregate route views, search volume, and server health metrics strictly to improve catalog quality and stream availability.',
        },
      ].map((sec) => (
        <section key={sec.title} className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
          <h2 className="font-editorial text-lg font-semibold">{sec.title}</h2>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{sec.body}</p>
        </section>
      ))}
    </div>
  );
}
