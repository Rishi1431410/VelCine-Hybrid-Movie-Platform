import React, { useEffect, useState, useRef } from 'react';
import {
  Home,
  Film,
  Tv,
  Sparkles,
  Compass,
  Users,
  Bookmark,
  Smartphone,
  User,
  Sliders,
  Command,
  Search,
  ChevronDown,
  Flame,
  Scale,
  ListMusic,
  Download,
  LogIn,
  LogOut,
  UserPlus,
  Radio,
  Compass as CompassMap,
  GitMerge,
  QrCode,
  Palette,
  RotateCcw,
  Check,
  Bot,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { hapticLight } from '../../native/haptics';
import { useTheme } from '../../context/ThemeContext';
import { useBrandLogo } from '../../context/BrandContext';
import { VelCineBrandMark } from '../brand/VelCineLogo';
import { replayWelcomeTour } from '../onboarding/WelcomeGuideTour';
import {
  CodexPetManifest,
  DEFAULT_CODEX_PET_ID,
  DEFAULT_CODEX_PET_SIZE,
  FALLBACK_CODEX_PETS,
  MAX_CODEX_PET_SIZE,
  MIN_CODEX_PET_SIZE,
  fetchCodexPetsRegistry,
  installCodexPetFromCli,
} from '../../utils/codexPets';

export type NavTabId =
  | 'home'
  | 'movies'
  | 'tv'
  | 'anime'
  | 'donghua'
  | 'live'
  | 'collections'
  | 'party'
  | 'library'
  | 'movie-map'
  | 'blend'
  | 'trending'
  | 'people'
  | 'compare'
  | 'playlists'
  | 'browse'
  | 'search-page'
  | 'download'
  | 'genre'
  | 'person'
  | 'collection'
  | 'playlist'
  | 'about'
  | 'dmca'
  | 'privacy'
  | 'terms'
  | 'contact'
  | 'faq'
  | 'login'
  | 'signup'
  | 'admin'
  | 'admin-login'
  | 'sync';

interface NavItem {
  id: NavTabId;
  name: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: string;
}

interface TubelightNavbarProps {
  activeTab: NavTabId;
  onTabChange: (tab: NavTabId) => void;
  onOpenPairing: () => void;
  onOpenSearch?: () => void;
  onOpenVault?: () => void;
  onOpenTasteTuner?: () => void;
  onOpenShortcuts?: () => void;
  currentUser?: { id: string; email: string; username: string; role: string } | null;
  onLogout?: () => void;
  isAdmin?: boolean;
  syncPetEnabled?: boolean;
  onToggleSyncPet?: () => void;
  activeCodexPetId?: string;
  onSelectCodexPet?: (petId: string) => void;
  codexPetSizePx?: number;
  onChangeCodexPetSize?: (sizePx: number) => void;
}

export function TubelightNavbar({
  activeTab,
  onTabChange,
  onOpenPairing,
  onOpenSearch,
  onOpenVault,
  onOpenTasteTuner,
  onOpenShortcuts,
  currentUser = null,
  onLogout,
  syncPetEnabled = false,
  onToggleSyncPet,
  activeCodexPetId = DEFAULT_CODEX_PET_ID,
  onSelectCodexPet,
  codexPetSizePx = DEFAULT_CODEX_PET_SIZE,
  onChangeCodexPetSize,
}: TubelightNavbarProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const lastScrollYRef = useRef(0);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isBrowseMenuOpen, setIsBrowseMenuOpen] = useState(false);
  const [codexPets, setCodexPets] = useState<CodexPetManifest[]>(FALLBACK_CODEX_PETS);
  const [cliPetInput, setCliPetInput] = useState('');
  const [cliPetStatus, setCliPetStatus] = useState<{ kind: 'idle' | 'loading' | 'ok' | 'err'; text: string }>({
    kind: 'idle',
    text: '',
  });

  useEffect(() => {
    if (!isProfileMenuOpen) return;
    let active = true;
    void fetchCodexPetsRegistry().then((list) => {
      if (active && list.length > 0) setCodexPets(list);
    });
    return () => {
      active = false;
    };
  }, [isProfileMenuOpen]);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const browseMenuRef = useRef<HTMLDivElement>(null);
  const { theme, setTheme, availableThemes } = useTheme();
  const { logoPreset, customLogoUrl } = useBrandLogo();

  // SmartNavbar scroll awareness: auto-hide on scroll down, snap back cleanly at top or on scroll up
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      setIsScrolled(currentScrollY > 20);

      if (currentScrollY <= 40) {
        setIsVisible(true);
      } else if (currentScrollY > lastScrollYRef.current && currentScrollY > 120) {
        setIsVisible(false);
        setIsProfileMenuOpen(false);
        setIsBrowseMenuOpen(false);
      } else if (currentScrollY < lastScrollYRef.current) {
        setIsVisible(true);
      }
      lastScrollYRef.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
      if (browseMenuRef.current && !browseMenuRef.current.contains(event.target as Node)) {
        setIsBrowseMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems: NavItem[] = [
    { id: 'home', name: 'Home', icon: Home },
    { id: 'movies', name: 'Movies', icon: Film },
    { id: 'tv', name: 'TV', icon: Tv },
    { id: 'anime', name: 'Anime', icon: Sparkles },
    { id: 'live', name: 'Live TV', icon: Radio },
    { id: 'party', name: 'Watch Party', icon: Users, badge: 'LIVE' },
    { id: 'library', name: 'Library', icon: Bookmark },
  ];

  const browseItems: Array<{ id: NavTabId; name: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
    { id: 'movie-map', name: 'Movie Map', icon: CompassMap },
    { id: 'blend', name: 'Blend', icon: GitMerge },
    { id: 'compare', name: 'Compare', icon: Scale },
    { id: 'trending', name: 'Trending', icon: Flame },
    { id: 'people', name: 'People', icon: User },
    { id: 'playlists', name: 'Playlists', icon: ListMusic },
    { id: 'browse', name: 'Explore Genres', icon: Compass },
    { id: 'download', name: 'Download App', icon: Download },
  ];

  const isWatchingOrInParty =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/watch') ||
      (window.location.pathname.startsWith('/party/') && window.location.pathname.length > 7));

  return (
    <>
      <header
        className={cn(
          'fixed top-0 inset-x-0 z-50 w-full transition-all duration-300 pointer-events-auto',
          isVisible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0',
          isScrolled
            ? 'bg-[#08090C]/90 backdrop-blur-xl border-b border-white/10 shadow-2xl py-3'
            : 'bg-gradient-to-b from-[#08090C]/90 via-[#08090C]/45 to-transparent py-3.5'
        )}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2">
          {/* Left: Brand Mark */}
          <button
            type="button"
            data-testid="navbar-brand-logo"
            aria-label="Go to VelCine Home"
            onClick={async () => {
              await hapticLight();
              onTabChange('home');
            }}
            className="flex items-center gap-2 cursor-pointer select-none group shrink-0 min-h-[44px] min-w-[44px] py-1 px-1 -ml-1 text-left bg-transparent border-0 focus:outline-none"
          >
            <VelCineBrandMark
              preset={logoPreset}
              customUrl={customLogoUrl}
              size={28}
              className="group-hover:scale-[1.03] transition-transform"
            />
          </button>

          {/* Center: Single-line whitespace-nowrap Navigation IA */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 p-1 rounded-full glass-hud-floating shadow-md border border-white/10">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-tab-${item.id}`}
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    'relative flex items-center gap-1 px-1.5 xl:px-2 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer select-none',
                    isActive
                      ? 'text-[#F4F1EA] bg-white/15 shadow-sm'
                      : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
                  )}
                >
                  <Icon size={12} className={cn('hidden xl:inline-block shrink-0', isActive ? 'text-[#E11D48]' : 'text-current')} />
                  <span>{item.name}</span>

                  {item.badge && (
                    <span className="text-[9px] font-mono-numbers px-1 rounded font-bold bg-[#E11D48]/30 text-[#E11D48]">
                      {item.badge}
                    </span>
                  )}

                  {isActive && (
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-5 h-0.5 bg-[#E11D48] rounded-full shadow-[0_0_10px_#E11D48]" />
                  )}
                </button>
              );
            })}

            {/* Compact Browse Discovery Dropdown */}
            <div className="relative" ref={browseMenuRef}>
              <button
                type="button"
                onClick={() => setIsBrowseMenuOpen((prev) => !prev)}
                data-testid="navbar-browse-btn"
                className={cn(
                  'flex items-center gap-1 px-2 xl:px-2.5 py-1.5 rounded-full text-[11px] xl:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer select-none',
                  ['movie-map', 'blend', 'trending', 'people', 'compare', 'playlists', 'browse', 'download', 'genre'].includes(activeTab)
                    ? 'text-[#F4F1EA] bg-white/15'
                    : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
                )}
              >
                <Compass size={13} />
                <span>Browse</span>
                <ChevronDown size={11} className={cn('transition-transform', isBrowseMenuOpen && 'rotate-180')} />
              </button>

              {isBrowseMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-[#0D0F14]/95 backdrop-blur-2xl border border-white/10 shadow-2xl p-1.5 z-50 flex flex-col gap-0.5 text-xs select-none">
                  {browseItems.map((bItem) => {
                    const BIcon = bItem.icon;
                    return (
                      <button
                        key={bItem.id}
                        type="button"
                        onClick={() => {
                          setIsBrowseMenuOpen(false);
                          onTabChange(bItem.id);
                        }}
                        className={cn(
                          'flex items-center gap-2.5 px-3 py-2 rounded-xl transition-colors cursor-pointer text-left',
                          activeTab === bItem.id
                            ? 'bg-[#E11D48]/20 text-[#F4F1EA] font-semibold'
                            : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10'
                        )}
                      >
                        <BIcon size={13} className="text-[#E11D48]" />
                        <span>{bItem.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right on Desktop (>= 1024px): Search ⌘K, Sync AI, Profile Dropdown */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                title="Search across all sources (Ctrl + K)"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-xs text-[#8E95A5] hover:text-[#F4F1EA] transition-all cursor-pointer border border-white/10 whitespace-nowrap"
              >
                <Search size={13} strokeWidth={1.75} className="text-[#E11D48]" />
                <span className="hidden xl:inline text-xs">Search</span>
                <kbd className="hidden sm:inline text-[9px] font-mono-numbers px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                  ⌘K
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                hapticLight();
                onTabChange('sync');
              }}
              className={cn(
                'flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border whitespace-nowrap select-none',
                activeTab === 'sync'
                  ? 'bg-[#F59E0B] text-[#08090C] border-[#F59E0B] shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                  : 'bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/30'
              )}
            >
              <Sparkles size={13} strokeWidth={1.75} />
              <span className="hidden sm:inline">Sync AI</span>
            </button>

            <button
              type="button"
              onClick={() => setIsProfileMenuOpen((prev) => !prev)}
              aria-label="Profile and Settings Menu"
              className="flex items-center gap-1.5 p-1 rounded-full bg-white/5 hover:bg-white/15 text-[#F4F1EA] border border-white/10 transition-all cursor-pointer"
            >
              <div className="w-6 h-6 rounded-full bg-[#E11D48] flex items-center justify-center text-[10px] font-bold text-white uppercase">
                {currentUser?.username ? currentUser.username.slice(0, 2) : 'VC'}
              </div>
              <ChevronDown
                size={12}
                strokeWidth={1.75}
                className={cn('text-[#8E95A5] transition-transform mr-1', isProfileMenuOpen && 'rotate-180')}
              />
            </button>
          </div>

          {/* Right on Mobile & Tablet (< 1024px): Compact 40x40 touch buttons */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            {onOpenSearch && (
              <button
                type="button"
                data-testid="mobile-search-btn"
                onClick={() => {
                  hapticLight();
                  onOpenSearch();
                }}
                className="w-10 h-10 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 border border-white/10 text-[#F4F1EA] transition-all cursor-pointer"
                title="Search"
              >
                <Search size={18} strokeWidth={1.75} className="text-[#E11D48]" />
              </button>
            )}

            <button
              type="button"
              data-testid="mobile-pairing-btn"
              onClick={() => {
                hapticLight();
                onOpenPairing();
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 border border-white/10 text-[#F4F1EA] transition-all cursor-pointer"
              title="Pair TV / Phone"
            >
              <QrCode size={18} strokeWidth={1.75} className="text-[#8E95A5]" />
            </button>

            <button
              type="button"
              data-testid="mobile-sync-btn"
              onClick={() => {
                hapticLight();
                onTabChange('sync');
              }}
              className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center border transition-all cursor-pointer',
                activeTab === 'sync'
                  ? 'bg-[#F59E0B] text-[#08090C] border-[#F59E0B] shadow-[0_0_12px_rgba(245,158,11,0.5)]'
                  : 'bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/30'
              )}
              title="Sync AI"
            >
              <Sparkles size={18} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              data-testid="mobile-profile-btn"
              onClick={() => {
                hapticLight();
                setIsProfileMenuOpen((prev) => !prev);
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/15 border border-white/10 cursor-pointer"
              aria-label="Profile and Settings Menu"
            >
              <div className="w-7 h-7 rounded-full bg-[#E11D48] flex items-center justify-center text-[10px] font-bold text-white uppercase">
                {currentUser?.username ? currentUser.username.slice(0, 2) : 'VC'}
              </div>
            </button>
          </div>
        </div>

        {/* Shared Profile Dropdown (Works smoothly on Desktop >= 1024px, Tablet 768px & Phone 390px) */}
        {isProfileMenuOpen && (
          <div
            ref={profileMenuRef}
            data-testid="profile-dropdown-menu"
            className="fixed top-16 right-3 sm:right-6 lg:right-8 w-72 max-w-[calc(100vw-24px)] max-h-[82vh] overflow-y-auto rounded-2xl bg-[#0D0F14]/95 backdrop-blur-2xl border border-white/10 shadow-2xl p-2 z-50 flex flex-col gap-1 text-xs select-none"
          >
            <div className="px-3 py-2 border-b border-white/10">
              <p className="font-semibold text-[#F4F1EA] truncate">
                {currentUser ? currentUser.username : 'VelCine Member'}
              </p>
              <p className="text-[10px] text-[#8E95A5] truncate">
                {currentUser ? currentUser.email : 'Guest Mode Active'}
              </p>
            </div>

            {!currentUser && (
              <div className="flex items-center gap-1.5 p-1 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    onTabChange('login');
                  }}
                  className="flex-1 min-h-[38px] flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  <LogIn size={13} />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    onTabChange('signup');
                  }}
                  className="flex-1 min-h-[38px] flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] font-medium cursor-pointer"
                >
                  <UserPlus size={13} />
                  <span>Sign Up</span>
                </button>
              </div>
            )}

            {currentUser?.role === 'admin' && (
              <button
                type="button"
                data-testid="admin-panel-link"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  onTabChange('admin');
                }}
                className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-[#F59E0B] hover:bg-[#F59E0B]/10 transition-colors cursor-pointer text-left font-semibold"
              >
                <Command size={14} />
                <span>Admin Command Center</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsProfileMenuOpen(false);
                onOpenPairing();
              }}
              className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer text-left"
            >
              <Smartphone size={14} />
              <span>Pair TV or Mobile</span>
            </button>

            {onOpenVault && (
              <button
                type="button"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  onOpenVault();
                }}
                className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer text-left"
              >
                <User size={14} />
                <span>BYOK Key Vault</span>
              </button>
            )}

            {onOpenTasteTuner && (
              <button
                type="button"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  onOpenTasteTuner();
                }}
                className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer text-left"
              >
                <Sliders size={14} />
                <span>Taste Tuner (ALS)</span>
              </button>
            )}

            {onOpenShortcuts && (
              <button
                type="button"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  onOpenShortcuts();
                }}
                className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer text-left"
              >
                <Command size={14} />
                <span>Keyboard Shortcuts</span>
              </button>
            )}

            {/* Theater Themes Picker */}
            <div className="pt-2 pb-1 border-t border-white/5 space-y-1">
              <span className="px-3 text-[10px] font-mono uppercase tracking-wider text-[#8E95A5] flex items-center gap-1.5">
                <Palette size={11} className="text-[#F59E0B]" />
                <span>Theater Themes</span>
              </span>
              <div className="grid grid-cols-1 gap-0.5 px-1" data-testid="theme-selector">
                {availableThemes.map((t) => {
                  const isCurrent = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`theme-option-${t.id}`}
                      onClick={() => {
                        hapticLight();
                        setTheme(t.id);
                      }}
                      className={cn(
                        'flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left',
                        isCurrent
                          ? 'bg-white/10 text-[#F4F1EA] font-semibold'
                          : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                          style={{ backgroundColor: t.colors.accent }}
                        />
                        <span className="truncate">{t.name}</span>
                      </div>
                      {isCurrent && <Check size={12} className="text-[#E11D48]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sync AI Roaming Companion Pet Toggle, Size Slider & CLI Installer */}
            {onToggleSyncPet && (
              <div className="border-t border-white/5 pt-1.5 pb-1 space-y-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={syncPetEnabled}
                  data-testid="navbar-sync-pet-toggle"
                  onClick={() => {
                    hapticLight();
                    onToggleSyncPet();
                  }}
                  className="w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2">
                    <Bot size={14} className={syncPetEnabled ? 'text-violet-400' : 'text-[#8E95A5]'} />
                    <span>Sync AI Pet</span>
                  </span>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold border transition-colors',
                      syncPetEnabled
                        ? 'bg-violet-500/25 text-violet-200 border-violet-400/50'
                        : 'bg-white/5 text-[#8E95A5] border-white/10'
                    )}
                  >
                    {syncPetEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* Live Pet Size Range Slider */}
                {onChangeCodexPetSize && (
                  <div className="px-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#8E95A5]">Pet Size</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          data-testid="navbar-pet-size-value"
                          className="font-mono text-[10px] text-[#F4F1EA]"
                        >
                          {codexPetSizePx}px
                        </span>
                        <button
                          type="button"
                          data-testid="navbar-pet-size-reset"
                          onClick={() => {
                            hapticLight();
                            onChangeCodexPetSize(DEFAULT_CODEX_PET_SIZE);
                          }}
                          className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-[9px] font-mono text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Pet Size"
                      data-testid="navbar-pet-size-slider"
                      min={MIN_CODEX_PET_SIZE}
                      max={MAX_CODEX_PET_SIZE}
                      step={4}
                      value={codexPetSizePx}
                      onChange={(e) => onChangeCodexPetSize(Number(e.target.value))}
                      className="w-full h-1.5 accent-violet-500 cursor-pointer"
                    />
                  </div>
                )}

                {onSelectCodexPet && (
                  <label className="flex items-center justify-between gap-2 px-3 py-1 text-[11px] text-[#8E95A5]">
                    <span className="truncate">Active Pet</span>
                    <select
                      aria-label="Active Codex Pet"
                      data-testid="navbar-active-pet-select"
                      value={activeCodexPetId}
                      onChange={(e) => {
                        hapticLight();
                        onSelectCodexPet(e.target.value);
                      }}
                      className="max-w-[136px] px-2 py-1 rounded-lg bg-[#12151C] border border-white/10 text-[#F4F1EA] text-[11px] font-mono focus:outline-none focus:border-violet-400 cursor-pointer"
                    >
                      {codexPets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Add Custom Pet via Codex Pets CLI */}
                {onSelectCodexPet && (
                  <div className="px-3 space-y-1">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const raw = cliPetInput.trim();
                        if (!raw || cliPetStatus.kind === 'loading') return;
                        setCliPetStatus({ kind: 'loading', text: 'Installing...' });
                        const res = await installCodexPetFromCli(raw);
                        if (!res.ok || !res.pet) {
                          setCliPetStatus({
                            kind: 'err',
                            text: res.error || 'Could not install pet.',
                          });
                          return;
                        }
                        if (res.pets && res.pets.length > 0) {
                          setCodexPets(res.pets);
                        }
                        onSelectCodexPet(res.pet.id);
                        setCliPetInput('');
                        setCliPetStatus({
                          kind: 'ok',
                          text: `Added & Activated (${res.pet.displayName})!`,
                        });
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        data-testid="navbar-pet-cli-input"
                        value={cliPetInput}
                        onChange={(e) => setCliPetInput(e.target.value)}
                        placeholder="Paste CLI: npx codex-pets add <name>"
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#12151C] border border-white/10 text-[10px] font-mono text-[#F4F1EA] placeholder-[#8E95A5]/70 focus:outline-none focus:border-violet-400"
                      />
                      <button
                        type="submit"
                        data-testid="navbar-pet-cli-add-btn"
                        disabled={!cliPetInput.trim() || cliPetStatus.kind === 'loading'}
                        className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white text-[10px] font-semibold cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </form>
                    {cliPetStatus.kind !== 'idle' && (
                      <p
                        data-testid="navbar-pet-cli-status"
                        className={cn(
                          'text-[10px] font-mono leading-tight',
                          cliPetStatus.kind === 'ok'
                            ? 'text-emerald-400'
                            : cliPetStatus.kind === 'err'
                              ? 'text-rose-400'
                              : 'text-violet-300'
                        )}
                      >
                        {cliPetStatus.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Replay App Tour Button */}
            <button
              type="button"
              data-testid="navbar-replay-tour-btn"
              onClick={() => {
                setIsProfileMenuOpen(false);
                hapticLight();
                replayWelcomeTour();
              }}
              className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer text-left border-t border-white/5"
            >
              <RotateCcw size={14} className="text-[#E11D48]" />
              <span>Replay App Tour</span>
            </button>

            {currentUser && onLogout && (
              <button
                type="button"
                onClick={() => {
                  setIsProfileMenuOpen(false);
                  onLogout();
                }}
                className="min-h-[38px] flex items-center gap-2 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer text-left border-t border-white/5 mt-1"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Premium Floating Mobile Bottom Nav (< 1024px, hidden on /watch/*, /party/*, and /admin*) */}
      {!isWatchingOrInParty &&
        !['admin', 'admin-login'].includes(activeTab) &&
        !(typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin')) && (
        <nav
          data-testid="mobile-bottom-nav"
          className="lg:hidden fixed bottom-3 inset-x-3 z-40 bg-[#08090C]/85 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] px-2 py-1.5 flex items-center justify-around pb-safe select-none"
        >
          {[
            { id: 'home' as NavTabId, name: 'Home', icon: Home },
            { id: 'browse' as NavTabId, name: 'Explore', icon: Compass },
            { id: 'live' as NavTabId, name: 'Live TV', icon: Radio },
            { id: 'party' as NavTabId, name: 'Watch Party', icon: Users },
            { id: 'library' as NavTabId, name: 'Library', icon: Bookmark },
          ].map((item) => {
            const Icon = item.icon;
            const isActive =
              activeTab === item.id ||
              (item.id === 'browse' &&
                ['browse', 'movies', 'tv', 'anime', 'donghua', 'movie-map', 'blend', 'trending', 'genre'].includes(
                  activeTab
                ));

            return (
              <button
                key={item.id}
                type="button"
                data-testid={`mobile-tab-${item.id}`}
                onClick={async () => {
                  await hapticLight();
                  onTabChange(item.id);
                }}
                className={cn(
                  'relative flex flex-col items-center justify-center min-w-[56px] min-h-[44px] py-1 px-2 rounded-2xl transition-all duration-200 cursor-pointer',
                  isActive ? 'text-[#F4F1EA]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                {isActive && (
                  <div className="absolute inset-0 bg-[#E11D48]/20 border border-[#E11D48]/40 rounded-2xl shadow-[0_0_12px_rgba(225,29,72,0.3)] transition-all" />
                )}
                <Icon
                  size={18}
                  strokeWidth={1.75}
                  className={cn('relative z-10 transition-colors', isActive ? 'text-[#E11D48]' : 'text-current')}
                />
                <span className="relative z-10 text-[10px] font-medium tracking-tight mt-0.5">{item.name}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
