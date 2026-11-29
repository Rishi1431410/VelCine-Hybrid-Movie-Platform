import { NavTabId } from '../navbar/TubelightNavbar';
import FuzzyCritterFooter, { FooterColumn } from '../ui/fuzzy-critter-footer';
import { VelCineBrandMark } from '../brand/VelCineLogo';
import { useBrandLogo } from '../../context/BrandContext';

interface FooterProps {
  localStoreStatus?: string;
  onNavigate: (tab: NavTabId) => void;
  onNavigateExplore: (category: string) => void;
  onOpenShortcuts: () => void;
  onOpenTasteTuner: () => void;
}

export function Footer({
  localStoreStatus: _localStoreStatus,
  onNavigate,
  onNavigateExplore,
  onOpenShortcuts,
  onOpenTasteTuner,
}: FooterProps) {
  const { logoPreset, customLogoUrl } = useBrandLogo();

  const columns: FooterColumn[] = [
    {
      title: 'Browse',
      links: [
        { label: 'Movies', href: '/movies', onClick: () => onNavigate('movies') },
        { label: 'TV Series', href: '/tv', onClick: () => onNavigate('tv') },
        { label: 'Anime', href: '/anime', onClick: () => onNavigate('anime') },
        { label: 'Donghua', href: '/donghua', onClick: () => onNavigate('donghua') },
        { label: 'Live TV', href: '/live', onClick: () => onNavigate('live') },
        { label: 'Explore Catalog', href: '/explore', onClick: () => onNavigateExplore('all') },
        { label: 'Collections', href: '/collections', onClick: () => onNavigate('collections') },
        { label: 'Compare', href: '/compare', onClick: () => onNavigate('compare') },
        { label: 'Playlists', href: '/playlists', onClick: () => onNavigate('playlists') },
        { label: 'People', href: '/people', onClick: () => onNavigate('people') },
      ],
    },
    {
      title: 'Legal & Support',
      links: [
        { label: 'About Us', href: '/about', onClick: () => onNavigate('about') },
        { label: 'DMCA & Copyright', href: '/dmca', onClick: () => onNavigate('dmca') },
        { label: 'Privacy Policy', href: '/privacy', onClick: () => onNavigate('privacy') },
        { label: 'Terms of Service', href: '/terms', onClick: () => onNavigate('terms') },
        { label: 'Contact & Report', href: '/contact', onClick: () => onNavigate('contact') },
        { label: 'Help / FAQ', href: '/faq', onClick: () => onNavigate('faq') },
      ],
    },
    {
      title: 'App & Shortcuts',
      links: [
        { label: 'Download App / PWA', href: '/download', onClick: () => onNavigate('download') },
        { label: 'Watch Party Rooms', href: '/party', onClick: () => onNavigate('party') },
        { label: 'Taste Profile Tuner', href: '#taste-tuner', onClick: onOpenTasteTuner },
        { label: 'Keyboard Shortcuts (?)', href: '#shortcuts', onClick: onOpenShortcuts },
      ],
    },
  ];

  const legalLinks = [
    { label: 'Privacy Policy', href: '/privacy', onClick: () => onNavigate('privacy') },
    { label: 'Terms of Service', href: '/terms', onClick: () => onNavigate('terms') },
    { label: 'DMCA', href: '/dmca', onClick: () => onNavigate('dmca') },
  ];

  return (
    <FuzzyCritterFooter
      data-testid="velcine-footer"
      wordmark="VelCine"
      name="VelCine"
      brandMark={
        <VelCineBrandMark
          preset={logoPreset}
          customUrl={customLogoUrl}
          size={30}
          wordmarkClassName="text-xl"
        />
      }
      tagline="Curated cinema discovery, synchronized watch parties, adaptive multi-audio playback, and privacy-first personal AI recommendations."
      attribution="Metadata, watch links & channels attributed to TMDB, JustWatch, AniList, Jikan / MyAnimeList, TVMaze (CC BY-SA 4.0), and iptv-org."
      columns={columns}
      legal={legalLinks}
      copyright="© 2026 VelCine. All rights reserved. Private Cinema Companion."
      dropLabel="Drop cinema critters"
      sound={false}
    />
  );
}
