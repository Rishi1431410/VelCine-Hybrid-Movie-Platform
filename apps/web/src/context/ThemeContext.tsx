import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';

export type ThemeId =
  | 'velcine-default'
  | 'rivo-noir'
  | 'cyber-neon'
  | 'horizon-light'
  | 'forest-lounge';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  isDark: boolean;
  colors: {
    bg: string;
    surface: string;
    accent: string;
    secondary: string;
    text: string;
  };
}

export const VELCINE_THEMES: ThemeDefinition[] = [
  {
    id: 'velcine-default',
    name: 'VelCine Velvet',
    tagline: 'Deep obsidian canvas with theatrical crimson velvet & amber accents',
    isDark: true,
    colors: {
      bg: '#08090C',
      surface: '#12151C',
      accent: '#E11D48',
      secondary: '#F59E0B',
      text: '#F4F1EA',
    },
  },
  {
    id: 'rivo-noir',
    name: 'Rivo Editorial Noir',
    tagline: 'Warm monochrome film noir with luminous cinema gold accents',
    isDark: true,
    colors: {
      bg: '#09090B',
      surface: '#141418',
      accent: '#EAB308',
      secondary: '#F59E0B',
      text: '#F4F1EA',
    },
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Grid Neon',
    tagline: 'Midnight electric cyan grid with high-contrast hot magenta highlights',
    isDark: true,
    colors: {
      bg: '#070812',
      surface: '#101326',
      accent: '#06B6D4',
      secondary: '#EC4899',
      text: '#F3F6FF',
    },
  },
  {
    id: 'horizon-light',
    name: 'Horizon Daylight',
    tagline: 'Pristine daytime gallery surface with bold crimson typography',
    isDark: false,
    colors: {
      bg: '#F7F7F9',
      surface: '#FFFFFF',
      accent: '#E11D48',
      secondary: '#D97706',
      text: '#111318',
    },
  },
  {
    id: 'forest-lounge',
    name: 'Forest & Amber Lounge',
    tagline: 'Atmospheric deep pine moss with warm amber glow & emerald velvet',
    isDark: true,
    colors: {
      bg: '#070D0C',
      surface: '#0F1A18',
      accent: '#10B981',
      secondary: '#F59E0B',
      text: '#EFF5F2',
    },
  },
];

interface ThemeContextValue {
  theme: ThemeId;
  themeConfig: ThemeDefinition;
  setTheme: (theme: ThemeId) => void;
  availableThemes: ThemeDefinition[];
}

const STORAGE_KEY_THEME = 'velcine_theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_THEME) as ThemeId | null;
      if (saved && VELCINE_THEMES.some((t) => t.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage restrictions
    }
    return 'velcine-default';
  });

  const setTheme = (newTheme: ThemeId) => {
    if (!VELCINE_THEMES.some((t) => t.id === newTheme)) return;
    setThemeState(newTheme);
    try {
      localStorage.setItem(STORAGE_KEY_THEME, newTheme);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    // Update theme-color meta tag if present
    const active = VELCINE_THEMES.find((t) => t.id === theme) || VELCINE_THEMES[0];
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', active.colors.bg);
    }
  }, [theme]);

  const themeConfig = useMemo(
    () => VELCINE_THEMES.find((t) => t.id === theme) || VELCINE_THEMES[0],
    [theme]
  );

  const value = useMemo(
    () => ({
      theme,
      themeConfig,
      setTheme,
      availableThemes: VELCINE_THEMES,
    }),
    [theme, themeConfig]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: 'velcine-default',
      themeConfig: VELCINE_THEMES[0],
      setTheme: () => {},
      availableThemes: VELCINE_THEMES,
    };
  }
  return ctx;
}
