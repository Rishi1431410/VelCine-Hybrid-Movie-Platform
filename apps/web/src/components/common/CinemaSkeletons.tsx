import { cn } from '../../lib/utils';

export function HeroSkeleton() {
  return (
    <div
      data-testid="hero-skeleton"
      aria-hidden="true"
      className="relative w-full h-[68vh] sm:h-[78vh] overflow-hidden bg-[var(--bg-canvas,#08090C)]"
    >
      <div className="velcine-skeleton w-full h-full opacity-60" />
      <div className="absolute bottom-14 left-6 sm:left-16 right-6 max-w-xl space-y-3">
        <div className="velcine-skeleton h-5 w-36 rounded-full" />
        <div className="velcine-skeleton h-10 sm:h-12 w-72 sm:w-96 rounded-xl" />
        <div className="velcine-skeleton h-4 w-full max-w-md rounded-lg" />
        <div className="flex items-center gap-2 pt-2">
          <div className="velcine-skeleton h-10 w-32 rounded-full" />
          <div className="velcine-skeleton h-10 w-28 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function PosterGridSkeleton({ count = 10, className }: { count?: number; className?: string }) {
  return (
    <div
      data-testid="poster-grid-skeleton"
      aria-hidden="true"
      className={cn(
        'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5 xl:gap-6',
        className
      )}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`poster-skel-${idx}`}
          className="rounded-2xl bg-[var(--bg-surface,#12151C)] border border-white/5 overflow-hidden"
        >
          <div className="velcine-skeleton aspect-[2/3] w-full" />
          <div className="p-3 space-y-2">
            <div className="velcine-skeleton h-3.5 w-3/4 rounded" />
            <div className="velcine-skeleton h-2.5 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div
      data-testid="detail-page-skeleton"
      aria-hidden="true"
      className="w-full min-h-screen bg-[var(--bg-canvas,#08090C)] p-6 sm:p-12 space-y-8"
    >
      <div className="velcine-skeleton h-[44vh] w-full rounded-3xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="velcine-skeleton h-64 rounded-2xl md:col-span-2" />
        <div className="velcine-skeleton h-64 rounded-2xl" />
      </div>
    </div>
  );
}

export function LiveTvGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      data-testid="livetv-grid-skeleton"
      aria-hidden="true"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`live-skel-${idx}`}
          className="p-4 rounded-2xl bg-[var(--bg-surface,#12151C)] border border-white/10 space-y-3"
        >
          <div className="flex items-center gap-3">
            <div className="velcine-skeleton w-11 h-11 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="velcine-skeleton h-3.5 w-2/3 rounded" />
              <div className="velcine-skeleton h-2.5 w-1/2 rounded" />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="velcine-skeleton h-4 w-16 rounded" />
            <div className="velcine-skeleton h-4 w-12 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
