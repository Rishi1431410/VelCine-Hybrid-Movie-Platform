/**
 * Media Image Resolver and Sanitizer
 * Resolves TMDB, Metahub, and CDN image URLs with graceful fallbacks
 */

export function resolvePosterUrl(url?: string, size: 'w342' | 'w500' | 'w780' | 'original' = 'w500'): string {
  if (!url || typeof url !== 'string' || url.trim() === '' || url.includes('null') || url.includes('undefined')) {
    return '';
  }

  const trimmed = url.trim();

  // If already full HTTP/HTTPS URL
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  // TMDB relative path
  if (trimmed.startsWith('/')) {
    return `https://image.tmdb.org/t/p/${size}${trimmed}`;
  }

  return trimmed;
}

export function resolveBackdropUrl(url?: string, size: 'w780' | 'w1280' | 'original' = 'w1280'): string {
  if (!url || typeof url !== 'string' || url.trim() === '' || url.includes('null') || url.includes('undefined')) {
    return '';
  }

  const trimmed = url.trim();

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `https://image.tmdb.org/t/p/${size}${trimmed}`;
  }

  return trimmed;
}

/**
 * Returns initials monogram for a title (e.g. "Interstellar" -> "IN", "The Dark Knight" -> "DK")
 */
export function getTitleMonogram(title: string): string {
  if (!title) return 'VC';
  const clean = title.replace(/^(the|a|an)\s+/i, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + (words[1]?.[0] || '')).toUpperCase();
}
