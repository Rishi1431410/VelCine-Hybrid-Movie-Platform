export function TermsPage() {
  return (
    <div data-testid="page-terms" className="max-w-3xl mx-auto px-6 sm:px-10 py-10 space-y-6 text-[var(--text-primary)]">
      <div className="space-y-2">
        <span className="text-xs font-mono uppercase tracking-widest text-[var(--accent-velvet)]">Terms of Service</span>
        <h1 className="font-editorial text-3xl font-bold">Terms of Use</h1>
      </div>

      {[
        {
          title: '1. Acceptable Use',
          body: 'By accessing VelCine you agree to use discovery, watchlist, and Watch Party features responsibly and in compliance with applicable local copyright laws. Automated scraping, abusive traffic bursts, or unauthorized administrative probing are strictly prohibited.',
        },
        {
          title: '2. User Accounts & Watch Party Conduct',
          body: 'Account holders are responsible for keeping credentials confidential. Hosts and guests in Watch Party rooms must maintain respectful conduct; moderators or administrators may disable abusive accounts.',
        },
        {
          title: '3. External Providers & Metadata Attribution',
          body: 'Third-party playback streams resolved through configured engines remain subject to each external provider’s availability and policies. Metadata and artwork are provided by TMDB and AniList.',
        },
        {
          title: '4. Disclaimer & Warranty',
          body: 'VelCine is provided "as is" without warranties of uninterrupted upstream availability. Administrators may toggle maintenance windows or server routing as required.',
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
