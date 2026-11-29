import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

export interface AmbientRgb {
  r: number;
  g: number;
  b: number;
}

interface AmbientColorContextValue {
  ambientRgb: AmbientRgb;
  rimCssColor: string;
  setHoverPosterAccent: (posterUrl?: string, genres?: string[], dominantColor?: string) => void;
  clearHoverAccent: () => void;
  setHeroAccent: (posterUrl?: string, genres?: string[], dominantColor?: string) => void;
}

const DEFAULT_CINEMA_RGB: AmbientRgb = { r: 225, g: 29, b: 72 }; // Velvet Crimson

const GENRE_PALETTE_MAP: Array<[string, AmbientRgb]> = [
  ['sci-fi', { r: 37, g: 99, b: 235 }],
  ['science fiction', { r: 37, g: 99, b: 235 }],
  ['cyberpunk', { r: 14, g: 165, b: 233 }],
  ['action', { r: 225, g: 29, b: 72 }],
  ['thriller', { r: 190, g: 18, b: 60 }],
  ['crime', { r: 217, g: 119, b: 6 }],
  ['horror', { r: 153, g: 27, b: 27 }],
  ['fantasy', { r: 217, g: 119, b: 6 }],
  ['adventure', { r: 245, g: 158, b: 11 }],
  ['donghua', { r: 217, g: 119, b: 6 }],
  ['anime', { r: 79, g: 70, b: 229 }],
  ['comedy', { r: 234, g: 88, b: 12 }],
  ['romance', { r: 225, g: 29, b: 72 }],
  ['drama', { r: 180, g: 83, b: 9 }],
];

export function hexToRgb(hex?: string): AmbientRgb | null {
  if (!hex) return null;
  const clean = hex.replace(/^#/, '');
  if (clean.length === 6) {
    const num = parseInt(clean, 16);
    if (!isNaN(num)) {
      return {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255,
      };
    }
  }
  return null;
}

export function fallbackRgbFromGenres(genres?: string[], seedUrl?: string): AmbientRgb {
  for (const g of genres || []) {
    const clean = g.toLowerCase();
    for (const [key, rgb] of GENRE_PALETTE_MAP) {
      if (clean.includes(key)) return rgb;
    }
  }
  if (seedUrl) {
    let hash = 0;
    for (let i = 0; i < seedUrl.length; i++) {
      hash = (hash * 31 + seedUrl.charCodeAt(i)) >>> 0;
    }
    return GENRE_PALETTE_MAP[hash % GENRE_PALETTE_MAP.length][1];
  }
  return DEFAULT_CINEMA_RGB;
}

const posterRgbCache = new Map<string, AmbientRgb>();

export function resolvePosterColor(
  posterUrl?: string,
  genres?: string[],
  dominantColor?: string
): AmbientRgb {
  if (dominantColor) {
    const parsed = hexToRgb(dominantColor);
    if (parsed) {
      if (posterUrl) posterRgbCache.set(posterUrl, parsed);
      return parsed;
    }
  }
  if (posterUrl && posterRgbCache.has(posterUrl)) {
    return posterRgbCache.get(posterUrl)!;
  }
  const fallback = fallbackRgbFromGenres(genres, posterUrl);
  if (posterUrl) posterRgbCache.set(posterUrl, fallback);
  return fallback;
}

const AmbientColorContext = createContext<AmbientColorContextValue>({
  ambientRgb: DEFAULT_CINEMA_RGB,
  rimCssColor: 'rgba(225, 29, 72, 0.35)',
  setHoverPosterAccent: () => {},
  clearHoverAccent: () => {},
  setHeroAccent: () => {},
});

export function AmbientColorProvider({ children }: { children: React.ReactNode }) {
  const [heroRgb, setHeroRgb] = useState<AmbientRgb>(DEFAULT_CINEMA_RGB);
  const [hoverRgb, setHoverRgb] = useState<AmbientRgb | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setHeroAccent = useCallback((posterUrl?: string, genres?: string[], dominantColor?: string) => {
    const initialRgb = resolvePosterColor(posterUrl, genres, dominantColor);
    setHeroRgb(initialRgb);

    if (!dominantColor && posterUrl && typeof window !== 'undefined' && !posterRgbCache.has(posterUrl + '_server')) {
      posterRgbCache.set(posterUrl + '_server', initialRgb);
      const genreParam = genres?.length ? `&genres=${encodeURIComponent(genres.join(','))}` : '';
      fetch(`/api/catalog/color?url=${encodeURIComponent(posterUrl)}${genreParam}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.rgb && typeof data.rgb.r === 'number') {
            posterRgbCache.set(posterUrl, data.rgb);
            setHeroRgb(data.rgb);
          }
        })
        .catch(() => {});
    }
  }, []);

  const setHoverPosterAccent = useCallback((posterUrl?: string, genres?: string[], dominantColor?: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const initialRgb = resolvePosterColor(posterUrl, genres, dominantColor);
    setHoverRgb(initialRgb);

    if (!dominantColor && posterUrl && typeof window !== 'undefined' && !posterRgbCache.has(posterUrl + '_server')) {
      posterRgbCache.set(posterUrl + '_server', initialRgb);
      const genreParam = genres?.length ? `&genres=${encodeURIComponent(genres.join(','))}` : '';
      fetch(`/api/catalog/color?url=${encodeURIComponent(posterUrl)}${genreParam}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.rgb && typeof data.rgb.r === 'number') {
            posterRgbCache.set(posterUrl, data.rgb);
            setHoverRgb(data.rgb);
          }
        })
        .catch(() => {});
    }
  }, []);

  const clearHoverAccent = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setHoverRgb(null), 120);
  }, []);

  const activeRgb = hoverRgb || heroRgb;
  const value = useMemo<AmbientColorContextValue>(
    () => ({
      ambientRgb: activeRgb,
      rimCssColor: `rgba(${activeRgb.r}, ${activeRgb.g}, ${activeRgb.b}, 0.42)`,
      setHoverPosterAccent,
      clearHoverAccent,
      setHeroAccent,
    }),
    [activeRgb, setHoverPosterAccent, clearHoverAccent, setHeroAccent]
  );

  return (
    <AmbientColorContext.Provider value={value}>
      {/* Fixed GPU-composited Radial Ambient Wash behind #08090C UI */}
      <div
        data-testid="ambient-color-wash"
        data-ambient-rgb={`${activeRgb.r},${activeRgb.g},${activeRgb.b}`}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-all duration-700 ease-out"
        style={{
          opacity: 0.22,
          background: `radial-gradient(ellipse 75% 55% at 50% 8%, rgba(${activeRgb.r}, ${activeRgb.g}, ${activeRgb.b}, 0.85) 0%, rgba(${activeRgb.r}, ${activeRgb.g}, ${activeRgb.b}, 0.25) 45%, transparent 80%)`,
        }}
      />
      {children}
    </AmbientColorContext.Provider>
  );
}

export function useAmbientPosterColor() {
  return useContext(AmbientColorContext);
}
