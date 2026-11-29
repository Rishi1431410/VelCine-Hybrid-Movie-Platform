import PathDrawingPortfolioHero from '../ui/path-drawing-portfolio-hero';
import { VelCineLogoIcon } from '../brand/VelCineLogo';
import { useBrandLogo } from '../../context/BrandContext';
import { cn } from '../../lib/utils';

export type VelCineLoaderMode = 'page' | 'choosing-server' | 'video';

interface VelCineLoaderProps {
  mode?: VelCineLoaderMode;
  serverName?: string;
  title?: string;
  fullScreen?: boolean;
  className?: string;
}

const MODE_COPY: Record<
  VelCineLoaderMode,
  { eyebrow: string; tagline: string; fromColor: string; toColor: string }
> = {
  page: {
    eyebrow: 'LOADING CINEMA',
    tagline: 'Preparing your cinema experience...',
    fromColor: '#E11D48',
    toColor: '#F59E0B',
  },
  'choosing-server': {
    eyebrow: 'CHOOSING BEST SERVER',
    tagline: 'Selecting the fastest available stream server...',
    fromColor: '#F59E0B',
    toColor: '#E11D48',
  },
  video: {
    eyebrow: 'PREPARING VIDEO',
    tagline: 'Your video is playing soon...',
    fromColor: '#E11D48',
    toColor: '#FB7185',
  },
};

export function VelCineLoader({
  mode = 'page',
  serverName,
  title,
  fullScreen = false,
  className,
}: VelCineLoaderProps) {
  const { logoPreset, customLogoUrl } = useBrandLogo();
  const cfg = MODE_COPY[mode];
  const dynamicTagline =
    mode === 'choosing-server' && serverName
      ? `Testing & connecting to ${serverName}...`
      : mode === 'video' && title
        ? `${title} — your video is playing soon...`
        : cfg.tagline;

  return (
    <div
      data-testid={`velcine-loader-${mode}`}
      className={cn(
        'relative overflow-hidden w-full flex flex-col items-center justify-center bg-[#08090C] select-none',
        fullScreen ? 'min-h-screen fixed inset-0 z-50' : 'flex-1 min-h-[280px] rounded-2xl',
        className
      )}
    >
      {/* Layered GPU-composited ambient color shifts (opacity-only transitions, zero repaint) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 velcine-ambient-a bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(225,29,72,0.22),transparent_70%),radial-gradient(ellipse_65%_55%_at_80%_100%,rgba(190,18,60,0.14),transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 velcine-ambient-b bg-[radial-gradient(ellipse_78%_58%_at_30%_10%,rgba(245,158,11,0.18),transparent_72%),radial-gradient(ellipse_60%_50%_at_75%_90%,rgba(180,83,9,0.14),transparent_74%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 velcine-ambient-c bg-[radial-gradient(ellipse_80%_60%_at_65%_5%,rgba(37,99,235,0.18),transparent_72%),radial-gradient(ellipse_60%_55%_at_20%_95%,rgba(30,58,138,0.16),transparent_74%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 velcine-ambient-d bg-[radial-gradient(ellipse_75%_58%_at_50%_100%,rgba(16,185,129,0.17),transparent_72%),radial-gradient(ellipse_60%_50%_at_25%_10%,rgba(6,78,59,0.15),transparent_74%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 film-grain-overlay opacity-[0.04]" />

      <div className="relative z-10 flex flex-col items-center justify-center w-full">
        <div className="mb-1 flex items-center justify-center opacity-90">
          <VelCineLogoIcon preset={logoPreset} customUrl={customLogoUrl} size={38} />
        </div>
        <PathDrawingPortfolioHero
          brand="VelCine"
          eyebrow={cfg.eyebrow}
          tagline={dynamicTagline}
          fromColor={cfg.fromColor}
          toColor={cfg.toColor}
          durationSec={3.6}
          fullScreen={false}
          showScrollCue={false}
        />
      </div>
    </div>
  );
}
