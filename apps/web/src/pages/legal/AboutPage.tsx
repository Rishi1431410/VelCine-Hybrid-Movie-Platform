import { Film, Sparkles, Users, ShieldCheck } from 'lucide-react';

export function AboutPage() {
  return (
    <div data-testid="page-about" className="max-w-4xl mx-auto px-6 sm:px-10 py-10 space-y-8 text-[var(--text-primary)]">
      <div className="space-y-3">
        <span className="text-xs font-mono uppercase tracking-widest text-[var(--accent-velvet)]">About VelCine</span>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
          Cinema Discovery Built Around Taste, Speed &amp; Privacy
        </h1>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
          VelCine brings together global theatrical cinema, episodic television, Japanese anime, and Chinese animation (Donghua) inside a responsive, local-first discovery companion.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          {
            icon: Sparkles,
            title: 'Hybrid ML Recommendations',
            desc: 'Matches titles using semantic embeddings, collaborative signals, and your interactive Taste Profile Tuner.',
          },
          {
            icon: Users,
            title: 'Synchronized Watch Parties',
            desc: 'Create or join synced screening rooms with shared timelines and group consensus picks.',
          },
          {
            icon: ShieldCheck,
            title: 'Client-Vault BYOK AI Concierge',
            desc: 'Connect Gemini, Groq, OpenAI, or OpenRouter using encrypted browser storage without sending your personal API keys to our servers.',
          },
          {
            icon: Film,
            title: 'Metadata & Broadcast Attribution',
            desc: 'VelCine uses the TMDB API (JustWatch watch-availability links), AniList GraphQL API, Jikan / MyAnimeList, TVMaze (CC BY-SA 4.0), and curated public iptv-org streams. This product is not endorsed or certified by TMDB, AniList, MyAnimeList, or TVMaze.',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
              <Icon size={20} className="text-[var(--accent-amber)]" />
              <h2 className="font-editorial text-lg font-semibold">{card.title}</h2>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{card.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
