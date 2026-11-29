import { useState } from 'react';
import { Film } from 'lucide-react';
import { cn } from '../../lib/utils';
import { getTitleMonogram, resolvePosterUrl } from '../../utils/mediaImage';

interface PosterFallbackProps {
  title?: string;
  aspectRatioClass?: string;
  className?: string;
}

/**
 * Pure Minimal Poster Fallback
 * Strictly renders NO badge overlays or duplicate status pills — parent MediaCard owns all overlays.
 */
export function PosterFallback({
  title = 'VelCine',
  aspectRatioClass = 'aspect-[2/3]',
  className,
}: PosterFallbackProps) {
  const monogram = getTitleMonogram(title);
  return (
    <div
      className={cn(
        'relative w-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#181B24] via-[#0F1117] to-[#08090C] overflow-hidden select-none',
        aspectRatioClass,
        className
      )}
    >
      <div className="flex flex-col items-center justify-center gap-2 text-center px-2">
        <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shadow-inner">
          <span className="font-editorial text-lg font-bold tracking-wider text-[#F4F1EA]">
            {monogram}
          </span>
        </div>
        {title && (
          <p className="text-xs font-medium text-[#F4F1EA]/80 line-clamp-2 max-w-[140px]">
            {title}
          </p>
        )}
      </div>
    </div>
  );
}

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackTitle?: string;
  aspectRatioClass?: string;
}

export function SafeImage({
  src,
  alt = '',
  className,
  fallbackTitle,
  aspectRatioClass = 'aspect-[2/3]',
  ...props
}: SafeImageProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const cleanSrc = resolvePosterUrl(src);

  if (!cleanSrc || hasError) {
    return (
      <PosterFallback
        title={fallbackTitle || alt}
        aspectRatioClass={aspectRatioClass}
        className={className}
      />
    );
  }

  return (
    <div className={cn('relative w-full overflow-hidden', aspectRatioClass)}>
      {!isLoaded && (
        <div className="absolute inset-0 bg-[#12151C] animate-pulse flex items-center justify-center">
          <Film size={18} className="text-white/20 animate-spin" />
        </div>
      )}
      <img
        src={cleanSrc}
        alt={alt}
        loading="lazy"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={cn(
          'w-full h-full object-cover transition-all duration-500',
          !isLoaded ? 'opacity-0 scale-95' : 'opacity-100 scale-100',
          className
        )}
        {...props}
      />
    </div>
  );
}
