import React from 'react';
import { cn } from '../../lib/utils';

export type BrandLogoPresetId =
  | 'vanguard-blade'
  | 'crimson-prism'
  | 'cinema-aperture'
  | 'crown-projector'
  | 'custom';

export interface BrandLogoOptionMeta {
  id: Exclude<BrandLogoPresetId, 'custom'>;
  name: string;
  subtitle: string;
}

export const BRAND_LOGO_OPTIONS: BrandLogoOptionMeta[] = [
  {
    id: 'vanguard-blade',
    name: '1 · Vanguard Blade (VC Crest)',
    subtitle: 'Crimson & molten-gold winged spearhead emblem',
  },
  {
    id: 'crimson-prism',
    name: '2 · Crimson Prism',
    subtitle: 'Faceted diamond VC monogram shield',
  },
  {
    id: 'cinema-aperture',
    name: '3 · Anamorphic Aperture',
    subtitle: 'Cinema shutter ring with golden play core',
  },
  {
    id: 'crown-projector',
    name: '4 · Crown Gate',
    subtitle: 'Architectural theater arch VC emblem',
  },
];

interface VelCineLogoIconProps {
  preset?: BrandLogoPresetId;
  customUrl?: string;
  size?: number;
  className?: string;
}

/**
 * Renders the selected VelCine emblem (4 built-in vector marks + custom GIF/image URL).
 */
export function VelCineLogoIcon({
  preset = 'vanguard-blade',
  customUrl,
  size = 28,
  className,
}: VelCineLogoIconProps) {
  const reactId = React.useId().replace(/:/g, '');

  if (preset === 'custom' && customUrl?.trim()) {
    return (
      <img
        src={customUrl.trim()}
        alt="VelCine Logo"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={cn('rounded-lg object-contain shrink-0', className)}
      />
    );
  }

  const goldId = `vc-gold-${reactId}`;
  const crimsonId = `vc-crimson-${reactId}`;
  const darkId = `vc-dark-${reactId}`;

  if (preset === 'crimson-prism') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn('shrink-0', className)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={crimsonId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="50%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id={goldId} x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <polygon points="32,3 61,32 32,61 3,32" fill="#0B0D12" stroke={`url(#${goldId})`} strokeWidth="2.5" />
        <polygon points="32,9 54,32 32,55 10,32" fill={`url(#${crimsonId})`} fillOpacity="0.22" />
        <path
          d="M17 22L28.5 45L35 30.5L45 45"
          stroke={`url(#${goldId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M47 23C43.5 20.5 38.5 21 36 24.5"
          stroke="#F4F1EA"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (preset === 'cinema-aperture') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn('shrink-0', className)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={crimsonId} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#9F1239" />
          </linearGradient>
          <linearGradient id={goldId} x1="18" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="28" fill="#08090C" stroke={`url(#${goldId})`} strokeWidth="2.5" />
        <circle cx="32" cy="32" r="22" stroke={`url(#${crimsonId})`} strokeWidth="2" strokeDasharray="10 6" />
        <path d="M24 21L45 32L24 43V21Z" fill={`url(#${crimsonId})`} stroke={`url(#${goldId})`} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M20 22L28 42" stroke="#F4F1EA" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (preset === 'crown-projector') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn('shrink-0', className)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={crimsonId} x1="32" y1="12" x2="32" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#E11D48" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="14" fill="#0A0C12" stroke={`url(#${goldId})`} strokeWidth="2.4" />
        <path d="M14 20L24 14L32 23L40 14L50 20L46 44H18L14 20Z" fill="#141822" stroke={`url(#${crimsonId})`} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M22 25L32 45L42 25" stroke={`url(#${goldId})`} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32" cy="14" r="3" fill="#F59E0B" />
      </svg>
    );
  }

  // Default Preset 1: 'vanguard-blade' (modeled directly on the user's crimson & gold winged blade crest)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldId} x1="12" y1="4" x2="52" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={crimsonId} x1="32" y1="10" x2="32" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="45%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
        <linearGradient id={darkId} x1="16" y1="12" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E2330" />
          <stop offset="100%" stopColor="#090B10" />
        </linearGradient>
      </defs>

      {/* Outer Dark Obsidian Crest */}
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#08090C" stroke="rgba(245, 158, 11, 0.28)" strokeWidth="1.5" />

      {/* Sculpted Wing Guard (Left & Right) */}
      <path
        d="M11 33C17 36.5 23 39 29 44.5L32 47.5L35 44.5C41 39 47 36.5 53 33C48 41 42 45 35 48.5L32 51.5L29 48.5C22 45 16 41 11 33Z"
        fill={`url(#${darkId})`}
        stroke={`url(#${goldId})`}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M14 37.5L26 43.5L23.5 46L14 37.5Z" fill={`url(#${crimsonId})`} />
      <path d="M50 37.5L38 43.5L40.5 46L50 37.5Z" fill={`url(#${crimsonId})`} />

      {/* Central Spearhead / Inverted V-Blade with Crimson Core */}
      <polygon
        points="32,7 43,32 32,45 21,32"
        fill={`url(#${darkId})`}
        stroke={`url(#${goldId})`}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points="32,14 37.5,31.5 32,40.5 26.5,31.5"
        fill={`url(#${crimsonId})`}
        stroke="#FDE68A"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />

      {/* Pommel Grip & Apex Tip */}
      <path d="M29 49H35L33.5 57.5L32 59.5L30.5 57.5L29 49Z" fill={`url(#${goldId})`} />
      <line x1="32" y1="15" x2="32" y2="39" stroke="#FFF1F2" strokeOpacity="0.65" strokeWidth="1" />
    </svg>
  );
}

interface VelCineBrandMarkProps {
  preset?: BrandLogoPresetId;
  customUrl?: string;
  size?: number;
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
}

export function VelCineBrandMark({
  preset = 'vanguard-blade',
  customUrl,
  size = 28,
  showWordmark = true,
  wordmarkClassName,
  className,
}: VelCineBrandMarkProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)}>
      <VelCineLogoIcon preset={preset} customUrl={customUrl} size={size} />
      {showWordmark && (
        <span
          className={cn(
            'font-editorial text-lg sm:text-xl font-extrabold tracking-tight text-[var(--text-primary,#F4F1EA)]',
            wordmarkClassName
          )}
        >
          Vel<span className="text-[var(--accent-velvet,#E11D48)]">Cine</span>
        </span>
      )}
    </span>
  );
}
