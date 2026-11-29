import { useState } from 'react';
import {
  Home,
  Film,
  Tv,
  Sparkles,
  Flame,
  Radio,
  Search,
  Bookmark,
  Settings,
} from 'lucide-react';
import { NavTabId } from './TubelightNavbar';
import { VelCineLogoIcon } from '../brand/VelCineLogo';
import { useBrandLogo } from '../../context/BrandContext';
import { cn } from '../../lib/utils';

interface TvSidebarRailProps {
  activeTab: NavTabId;
  onTabChange: (tab: NavTabId) => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

export function TvSidebarRail({
  activeTab,
  onTabChange,
  onOpenSearch,
  onOpenSettings,
}: TvSidebarRailProps) {
  const [expanded, setExpanded] = useState(false);
  const { logoPreset, customLogoUrl } = useBrandLogo();

  const items: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    onSelect: () => void;
  }> = [
    { id: 'home', label: 'Home', icon: Home, onSelect: () => onTabChange('home') },
    { id: 'movies', label: 'Movies', icon: Film, onSelect: () => onTabChange('movies') },
    { id: 'tv', label: 'TV Series', icon: Tv, onSelect: () => onTabChange('tv') },
    { id: 'anime', label: 'Anime', icon: Sparkles, onSelect: () => onTabChange('anime') },
    { id: 'donghua', label: 'Donghua', icon: Flame, onSelect: () => onTabChange('donghua') },
    { id: 'live', label: 'Live TV', icon: Radio, onSelect: () => onTabChange('live') },
    { id: 'search', label: 'Search', icon: Search, onSelect: onOpenSearch },
    { id: 'library', label: 'Library', icon: Bookmark, onSelect: () => onTabChange('library') },
    { id: 'settings', label: 'Settings', icon: Settings, onSelect: onOpenSettings },
  ];

  return (
    <aside
      data-testid="tv-sidebar-rail"
      aria-label="VelCine TV Navigation"
      onFocus={() => setExpanded(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setExpanded(false);
        }
      }}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      className={cn(
        'fixed left-0 top-0 bottom-0 z-40 hidden flex-col justify-between py-8 px-3 transition-all duration-200',
        'bg-[#08090C]/92 backdrop-blur-xl border-r border-white/10 shadow-2xl',
        expanded ? 'w-56' : 'w-20'
      )}
    >
      <div className="flex items-center gap-3 px-2">
        <VelCineLogoIcon preset={logoPreset} customUrl={customLogoUrl} size={32} />
        {expanded && (
          <span className="font-editorial text-lg font-extrabold tracking-tight text-[#F4F1EA]">
            Vel<span className="text-[#E11D48]">Cine</span>
          </span>
        )}
      </div>

      <nav className="flex flex-col gap-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-tv-focusable="true"
              data-testid={`tv-nav-${item.id}`}
              aria-label={item.label}
              onClick={item.onSelect}
              className={cn(
                'flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap overflow-hidden',
                isActive
                  ? 'bg-[#E11D48] text-white shadow-lg shadow-rose-900/40'
                  : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10'
              )}
            >
              <Icon size={18} className="shrink-0" />
              {expanded && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="px-2 text-[10px] font-mono text-[#8E95A5]">
        {expanded ? 'DPAD / OK READY' : 'TV'}
      </div>
    </aside>
  );
}
