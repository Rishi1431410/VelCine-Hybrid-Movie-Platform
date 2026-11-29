import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.velcine.app',
  appName: 'VelCine',
  webDir: 'dist',
  backgroundColor: '#08090C',
  server: {
    androidScheme: 'https',
    cleartext: true, // Allow LAN/local development endpoints
  },
  plugins: {
    CapacitorHttp: {
      enabled: true, // Native Android HTTP transport for direct TMDB/AniList/IPTV/TVmaze without browser CORS limits
    },
    CapacitorUpdater: {
      autoUpdate: false, // Strict self-hosted mode: zero third-party Capgo cloud telemetry
      resetWhenUpdate: false,
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      launchFadeOutDuration: 400,
      backgroundColor: '#08090C',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    SystemBars: {
      insetsHandling: 'css',
      style: 'DARK',
    },
    StatusBar: {
      backgroundColor: '#08090C',
      style: 'DARK',
    },
  },
};

export default config;
