import { useState, useEffect, useRef } from 'react';
import { Search, X, Play, Loader2, Sparkles, Star } from 'lucide-react';
import { CatalogClient } from '../../services/catalogClient';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onViewAllResults?: (query: string) => void;
}

export function GlobalSearchModal({ isOpen, onClose, onSelectMovie, onViewAllResults }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<FeaturedMovie[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [isOpen]);

  // Reliable Escape handler whenever modal is open
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await CatalogClient.searchCatalog(query);
        setResults(res);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  if (!isOpen) return null;

  const handleSelect = (item: FeaturedMovie) => {
    onClose();
    onSelectMovie(item);
  };

  return (
    <div
      data-testid="search-backdrop"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/80 backdrop-blur-md animate-fade-in select-none"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search Catalog"
        data-testid="search-dialog"
        className="w-full max-w-2xl bg-[#0D0F14] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header with Clickable ESC and Prominent X Close Button */}
        <div className="relative flex items-center px-4 py-3.5 border-b border-white/10 bg-white/5 gap-2">
          <Search size={18} className="text-[#8E95A5] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, TV shows, anime..."
            className="w-full bg-transparent text-[#F4F1EA] text-sm placeholder:text-[#8E95A5] focus:outline-none"
          />
          {loading && <Loader2 size={16} className="animate-spin text-[#E11D48] shrink-0" />}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            data-testid="search-esc-btn"
            className="hidden sm:inline-block text-[10px] font-mono-numbers px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer shrink-0"
          >
            ESC
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Search Modal"
            data-testid="search-close-btn"
            className="p-1.5 rounded-full bg-white/5 hover:bg-[#E11D48] text-[#8E95A5] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search Results List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
          {!query && (
            <div className="py-12 text-center text-[#8E95A5] text-xs space-y-2">
              <Sparkles size={24} className="mx-auto text-[#F59E0B] opacity-60" />
              <p>Search thousands of movies, series, and anime on VelCine.</p>
              <p className="text-[10px] font-mono-numbers text-white/40">
                Includes Global Cinema, Bollywood, Pan-India, K-Drama &amp; Anime
              </p>
            </div>
          )}

          {query && !loading && results.length === 0 && (
            <div className="py-12 text-center text-[#8E95A5] text-xs">
              No titles found for &quot;{query}&quot;
            </div>
          )}

          {results.map((item) => (
            <div
              key={`${item.mediaType}_${item.id}`}
              onClick={() => handleSelect(item)}
              className="flex items-center justify-between p-2.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-14 rounded-md overflow-hidden bg-white/5 flex-shrink-0">
                  <SafeImage
                    src={item.posterUrl}
                    alt={item.title}
                    fallbackTitle={item.title}
                    aspectRatioClass="w-10 h-14"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex flex-col">
                  <h4 className="text-sm font-semibold text-[#F4F1EA] truncate group-hover:text-[#E11D48] transition-colors">
                    {item.title}
                  </h4>
                  <div className="flex items-center gap-2 text-xs text-[#8E95A5] font-mono-numbers">
                    <span>{item.releaseYear}</span>
                    <span>•</span>
                    <span className="capitalize">{item.mediaType}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                      <Star size={10} className="fill-[#F59E0B]" />
                      {item.rating.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>

                <div className="flex items-center gap-2 pl-3">
                  <button
                    type="button"
                    aria-label={`Open ${item.title}`}
                    className="w-8 h-8 rounded-full bg-[#E11D48] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Play size={14} className="fill-white translate-x-0.5" />
                  </button>
                </div>
              </div>
            ))}

          {query.trim() && onViewAllResults && (
            <button
              type="button"
              onClick={() => {
                const q = query.trim();
                onClose();
                onViewAllResults(q);
              }}
              className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-[#E11D48] text-xs font-semibold text-[#F4F1EA] transition-colors cursor-pointer"
            >
              View All Results for &quot;{query.trim()}&quot; →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
